import { Prisma } from "@prisma/client";
import { prisma } from "../connections/prisma.conn";
import { approvedClaimsQuerySchema, transactionsQuerySchema, type ApprovedClaimsQuery, type TransactionsQuery } from "../models/report.model";
import { transactionDto } from "../utils/mappers";
import { notFound } from "../utils/errors";
import { toCsv } from "../utils/csv";
import { ok } from "../utils/http";

const DAY = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

// Management reports. Approved claims = everything a medical officer has
// approved, whether or not it has been paid yet.
class ReportController {
  private async approvedClaims(query: ApprovedClaimsQuery) {
    if (query.facilityId && !(await prisma.facility.findUnique({ where: { id: query.facilityId } }))) {
      throw notFound("Facility not found");
    }
    const where: Prisma.ClaimWhereInput = {
      status: { in: ["Approved", "Paid"] },
      reviewedAt: { not: null, ...(query.from && { gte: query.from }), ...(query.to && { lt: query.to }) },
      ...(query.facilityId && { facilityId: query.facilityId }),
    };
    const claims = await prisma.claim.findMany({
      where,
      include: { facility: true, docs: { select: { kind: true } } },
      orderBy: { reviewedAt: "desc" },
    });

    const rows = claims.map((c) => ({
      id: c.id,
      name: c.name,
      kad: c.kad,
      facilityId: c.facilityId,
      facilityName: c.facility.name,
      facilityCode: c.facility.code,
      services: c.dx,
      amount: c.amount,
      linked: c.linked,
      status: c.status,
      approvedBy: c.reviewedBy,
      approvedAt: c.reviewedAt,
      paymentProofs: c.docs.filter((d) => d.kind === "payment-proof").length,
      submittedAt: c.createdAt,
    }));

    const sum = (list: { amount: number }[]) => list.reduce((a, r) => a + r.amount, 0);
    const byFacility = Object.values(
      rows.reduce<Record<string, { facilityId: string; facilityName: string; count: number; amount: number }>>((acc, r) => {
        const entry = (acc[r.facilityId] ??= { facilityId: r.facilityId, facilityName: r.facilityName, count: 0, amount: 0 });
        entry.count += 1;
        entry.amount += r.amount;
        return acc;
      }, {}),
    ).sort((a, b) => b.amount - a.amount);

    return {
      rows,
      totals: {
        count: rows.length,
        amount: sum(rows),
        paidAmount: sum(rows.filter((r) => r.status === "Paid")),
        awaitingPaymentAmount: sum(rows.filter((r) => r.status === "Approved")),
        byFacility,
      },
    };
  }

  async approvedClaimsReport(rawQuery: unknown) {
    const query = approvedClaimsQuerySchema.parse(rawQuery);
    return ok(await this.approvedClaims(query));
  }

  // The same report as a spreadsheet-friendly CSV (UTF-8 with BOM so Excel reads ₦ and accents).
  async approvedClaimsCsv(rawQuery: unknown) {
    const query = approvedClaimsQuerySchema.parse(rawQuery);
    const { rows, totals } = await this.approvedClaims(query);

    const lines: (string | number | null)[][] = [
      ["Claim", "Enrollee", "Enrollee number", "Facility", "Facility code", "Services", "Amount (NGN)", "Linked code", "Status", "Approved by", "Approved on", "Submitted on", "Payment proofs"],
      ...rows.map((r) => [r.id, r.name, r.kad, r.facilityName, r.facilityCode, r.services, r.amount, r.linked, r.status, r.approvedBy, DAY(r.approvedAt), DAY(r.submittedAt), r.paymentProofs]),
      [],
      ["Claims", totals.count],
      ["Total approved (NGN)", totals.amount],
      ["Paid (NGN)", totals.paidAmount],
      ["Awaiting payment (NGN)", totals.awaitingPaymentAmount],
    ];
    const body = toCsv(lines);

    const facility = query.facilityId ? `-${query.facilityId}` : "";
    const range = query.from || query.to ? `-${DAY(query.from ?? null) || "start"}_to_${DAY(query.to ?? null) || "now"}` : "-all-time";
    return { body, filename: `approved-claims${facility}${range}.csv` };
  }

  // Money in (premiums from self-enrollment) against money out (claim payments, refunds).
  // Only confirmed entries count towards the totals; pending and failed are counted apart.
  private async transactions(query: TransactionsQuery) {
    const rows = (
      await prisma.transaction.findMany({
        where: {
          ...((query.from || query.to) && { date: { ...(query.from && { gte: query.from }), ...(query.to && { lt: query.to }) } }),
          ...(query.status && { status: query.status }),
        },
        orderBy: { date: "desc" },
      })
    )
      .map(transactionDto)
      .filter((t) => !query.direction || t.direction.toLowerCase() === query.direction);

    const sum = (list: { amount: number }[]) => list.reduce((a, r) => a + r.amount, 0);
    const confirmed = rows.filter((r) => r.status === "Confirmed");
    const incoming = confirmed.filter((r) => r.direction === "Incoming");
    const outgoing = confirmed.filter((r) => r.direction === "Outgoing");
    const bySource = Object.values(
      confirmed.reduce<Record<string, { source: string; direction: string; count: number; amount: number }>>((acc, r) => {
        const entry = (acc[r.source] ??= { source: r.source, direction: r.direction, count: 0, amount: 0 });
        entry.count += 1;
        entry.amount += r.amount;
        return acc;
      }, {}),
    ).sort((a, b) => b.amount - a.amount);

    return {
      rows,
      totals: {
        count: rows.length,
        incoming: { count: incoming.length, amount: sum(incoming) },
        outgoing: { count: outgoing.length, amount: sum(outgoing) },
        net: sum(incoming) - sum(outgoing),
        pending: { count: rows.filter((r) => r.status === "Pending").length, amount: sum(rows.filter((r) => r.status === "Pending")) },
        failed: { count: rows.filter((r) => r.status === "Failed").length, amount: sum(rows.filter((r) => r.status === "Failed")) },
        bySource,
      },
    };
  }

  async transactionsReport(rawQuery: unknown) {
    return ok(await this.transactions(transactionsQuerySchema.parse(rawQuery)));
  }

  async transactionsCsv(rawQuery: unknown) {
    const query = transactionsQuerySchema.parse(rawQuery);
    const { rows, totals } = await this.transactions(query);
    const lines: (string | number | null)[][] = [
      ["Reference", "Date", "Direction", "Source", "Type", "Enrollee / counterparty", "Claim", "Amount (NGN)", "Status"],
      ...rows.map((r) => [r.ref, DAY(r.date), r.direction, r.source, r.type, r.who, r.claimId ?? "", r.amount, r.status]),
      [],
      ["Confirmed incoming (NGN)", totals.incoming.amount],
      ["Confirmed outgoing (NGN)", totals.outgoing.amount],
      ["Net (NGN)", totals.net],
      ["Pending entries", totals.pending.count],
      ["Failed entries", totals.failed.count],
    ];
    const range = query.from || query.to ? `-${DAY(query.from ?? null) || "start"}_to_${DAY(query.to ?? null) || "now"}` : "-all-time";
    return { body: toCsv(lines), filename: `transactions${query.direction ? `-${query.direction}` : ""}${range}.csv` };
  }
}

export default new ReportController();
