import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Prisma } from "@prisma/client";
import { config } from "../config";
import { prisma } from "../connections/prisma.conn";
import type { AuthUser } from "../middlewares/auth.middleware";
import { formatSize, removeUploaded } from "../middlewares/upload.middleware";
import { paymentHistoryQuerySchema, recordPaymentSchema } from "../models/payment.model";
import { badRequest, conflict, notFound } from "../utils/errors";
import { created, ok } from "../utils/http";
import { generateRef, nextSeq } from "../utils/ids";
import { dueByFacility } from "../utils/payments";

const paymentDto = (p: Prisma.PaymentGetPayload<{ include: { facility: true; claims: { select: { id: true } } } }>) => ({
  id: p.id,
  facilityId: p.facilityId,
  facilityName: p.facility.name,
  facilityCode: p.facility.code,
  amount: p.amount,
  claimCount: p.claimCount,
  claimIds: p.claims.map((c) => c.id).sort(),
  reference: p.reference,
  note: p.note,
  paidBy: p.paidBy,
  paidAt: p.paidAt,
});

class PaymentController {
  // Everything owed right now, facility by facility, with the claims behind each total.
  async due() {
    const facilities = await dueByFacility();
    return ok({
      facilities,
      totals: {
        facilities: facilities.length,
        claims: facilities.reduce((a, f) => a + f.claimCount, 0),
        amount: facilities.reduce((a, f) => a + f.amount, 0),
      },
    });
  }

  async history(rawQuery: unknown) {
    const query = paymentHistoryQuerySchema.parse(rawQuery);
    const rows = await prisma.payment.findMany({
      where: {
        ...(query.facilityId && { facilityId: query.facilityId }),
        ...((query.from || query.to) && { paidAt: { ...(query.from && { gte: query.from }), ...(query.to && { lt: query.to }) } }),
      },
      include: { facility: true, claims: { select: { id: true } } },
      orderBy: { paidAt: "desc" },
    });
    return ok({ rows: rows.map(paymentDto), totals: { count: rows.length, amount: rows.reduce((a, p) => a + p.amount, 0) } });
  }

  // Pays the chosen approved claims of one facility in a single payment. The claims
  // are exactly the ones the person saw: if any has since been paid or changed, nothing happens.
  async record(body: unknown, files: Express.Multer.File[] = [], user: AuthUser) {
    const copies: string[] = [];
    try {
      const input = recordPaymentSchema.parse(body);
      if (new Set(input.claimIds).size !== input.claimIds.length) throw badRequest("A claim is listed twice");
      const facility = await prisma.facility.findUnique({ where: { id: input.facilityId } });
      if (!facility) throw notFound("Facility not found");

      const payment = await prisma.$transaction(async (tx) => {
        const claims = await tx.claim.findMany({ where: { id: { in: input.claimIds }, facilityId: facility.id, status: "Approved" } });
        if (claims.length !== input.claimIds.length) {
          throw conflict("Some of these claims are no longer awaiting payment. Refresh the page and try again.");
        }
        const total = claims.reduce((a, c) => a + c.amount, 0);
        if (total !== input.expectedTotal) {
          throw conflict("The amounts have changed since you opened this. Refresh the page and check the total.");
        }

        const id = `PAY-${await nextSeq("PAY", tx)}`;
        await tx.payment.create({
          data: { id, facilityId: facility.id, amount: total, claimCount: claims.length, reference: input.reference, note: input.note, paidBy: user.name, paidById: user.id },
        });

        // One ledger line per claim, as when a claim is paid on its own.
        const refs = new Set<string>();
        while (refs.size < claims.length) refs.add(generateRef("RMT"));
        const taken = await tx.transaction.findMany({ where: { ref: { in: [...refs] } }, select: { ref: true } });
        if (taken.length) throw conflict("Could not generate unique payment references, please try again");
        const refList = [...refs];

        for (const [i, claim] of claims.entries()) {
          await tx.transaction.create({
            data: { ref: refList[i], who: `${facility.name} (${claim.id})`, type: "Facility payment", amount: claim.amount, status: "Confirmed" },
          });
          // The same proof of payment goes on every claim; each gets its own copy of the file.
          const docs = files.map((f) => {
            let storedName = f.filename;
            if (i > 0) {
              storedName = `${crypto.randomUUID().replace(/-/g, "")}${path.extname(f.filename)}`;
              fs.copyFileSync(path.join(config.uploadDir, f.filename), path.join(config.uploadDir, storedName));
              copies.push(storedName);
            }
            return { file: f.originalname, size: formatSize(f.size), storedName, kind: "payment-proof", uploadedBy: user.name };
          });
          await tx.claim.update({ where: { id: claim.id }, data: { status: "Paid", paymentId: id, docs: { create: docs } } });
        }
        return tx.payment.findUniqueOrThrow({ where: { id }, include: { facility: true, claims: { select: { id: true } } } });
      });
      return created(paymentDto(payment));
    } catch (err) {
      // Don't leave the proof files (or copies of them) behind if nothing was recorded.
      files.forEach((f) => removeUploaded(f.filename));
      copies.forEach((name) => removeUploaded(name));
      throw err;
    }
  }
}

export default new PaymentController();
