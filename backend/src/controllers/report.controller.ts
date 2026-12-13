import { Prisma } from "@prisma/client";
import { prisma } from "../connections/prisma.conn";
import {
  approvedClaimsQuerySchema,
  facilitySummaryQuerySchema,
  transactionsQuerySchema,
  type ApprovedClaimsQuery,
  type FacilitySummaryQuery,
  type TransactionsQuery,
} from "../models/report.model";
import { transactionDto } from "../utils/mappers";
import { notFound } from "../utils/errors";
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
      status: query.status ?? { in: ["Approved", "Paid"] },
      ...(query.q && {
        OR: (["id", "name", "kad", "dx", "linked"] as const).map((field) => ({ [field]: { contains: query.q, mode: "insensitive" as const } })),
      }),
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

  // The same report as rows, for a spreadsheet (CSV) or a document (PDF).
  async approvedClaimsTable(rawQuery: unknown) {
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

    const facility = query.facilityId ? `-${query.facilityId}` : "";
    const range = query.from || query.to ? `-${DAY(query.from ?? null) || "start"}_to_${DAY(query.to ?? null) || "now"}` : "-all-time";
    const window = query.from || query.to ? `Approved ${DAY(query.from ?? null) || "…"} to ${DAY(query.to ?? null) || "now"}` : "All time";
    return {
      lines,
      base: `approved-claims${facility}${range}`,
      title: "Approved claims",
      subtitle: [window, query.facilityId && `Facility ${query.facilityId}`, query.status, query.q && `search "${query.q}"`].filter(Boolean).join("  ·  "),
      columns: ["Claim", "Enrollee", "Facility", "Services", "Amount (NGN)", "Linked code", "Status", "Approved by", "Approved on"],
    };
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
      .filter((t) => !query.direction || t.direction.toLowerCase() === query.direction)
      .filter((t) => !query.q || [t.ref, t.who, t.claimId].some((v) => v?.toLowerCase().includes(query.q!.toLowerCase())));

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

  async transactionsTable(rawQuery: unknown) {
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
    const window = query.from || query.to ? `${DAY(query.from ?? null) || "…"} to ${DAY(query.to ?? null) || "now"}` : "All time";
    return {
      lines,
      base: `transactions${query.direction ? `-${query.direction}` : ""}${range}`,
      title: "Transactions",
      subtitle: [window, query.direction, query.status, query.q && `search "${query.q}"`].filter(Boolean).join("  ·  "),
    };
  }

  // Codes and claims for each facility in each month, counted by the day they were created.
  private async facilitySummary(query: FacilitySummaryQuery) {
    const created = (query.from || query.to) && { createdAt: { ...(query.from && { gte: query.from }), ...(query.to && { lt: query.to }) } };
    const id = query.facilityId;
    if (id && !(await prisma.facility.findUnique({ where: { id } }))) throw notFound("Facility not found");
    const [facilities, requests, claims] = await Promise.all([
      prisma.facility.findMany({ select: { id: true, name: true, code: true } }),
      prisma.codeRequest.findMany({
        where: { ...created, ...(id && { OR: [{ refFacilityId: id }, { recvFacilityId: id }] }) },
        select: { createdAt: true, status: true, refFacilityId: true, recvFacilityId: true },
      }),
      prisma.claim.findMany({
        where: { ...created, ...(id && { facilityId: id }) },
        select: { createdAt: true, status: true, amount: true, facilityId: true },
      }),
    ]);

    const zero = () => ({
      codesRequested: 0, codesApproved: 0, codesRejected: 0, codesPending: 0, codesReceived: 0,
      claimsSubmitted: 0, claimsApproved: 0, claimsRejected: 0, claimsAmount: 0, approvedAmount: 0, paidAmount: 0,
    });
    const month = (d: Date) => new Date(d.getTime() - query.tz * 60_000).toISOString().slice(0, 7);
    const cells = new Map<string, ReturnType<typeof zero> & { month: string; facilityId: string }>();
    const cell = (m: string, facilityId: string) => {
      const key = `${m}|${facilityId}`;
      if (!cells.has(key)) cells.set(key, { month: m, facilityId, ...zero() });
      return cells.get(key)!;
    };

    for (const r of requests) {
      const m = month(r.createdAt);
      if (!id || r.refFacilityId === id) {
        const c = cell(m, r.refFacilityId); // requests count for the facility that asked
        c.codesRequested += 1;
        if (r.status === "Approved") c.codesApproved += 1;
        else if (r.status === "Rejected") c.codesRejected += 1;
        else c.codesPending += 1;
      }
      if (!id || r.recvFacilityId === id) cell(m, r.recvFacilityId).codesReceived += 1;
    }
    for (const claim of claims) {
      const c = cell(month(claim.createdAt), claim.facilityId);
      c.claimsSubmitted += 1;
      c.claimsAmount += claim.amount;
      if (claim.status === "Approved" || claim.status === "Paid") {
        c.claimsApproved += 1;
        c.approvedAmount += claim.amount;
      }
      if (claim.status === "Paid") c.paidAmount += claim.amount;
      if (claim.status === "Rejected") c.claimsRejected += 1;
    }

    const rate = (approved: number, rejected: number) => (approved + rejected ? Math.round((approved / (approved + rejected)) * 100) : null);
    const rows = [...cells.values()]
      .map((c) => {
        const f = facilities.find((x) => x.id === c.facilityId);
        return { ...c, facilityName: f?.name ?? "—", facilityCode: f?.code ?? "—", codeApprovalRate: rate(c.codesApproved, c.codesRejected) };
      })
      .sort((a, b) => b.month.localeCompare(a.month) || a.facilityName.localeCompare(b.facilityName));

    const totals = rows.reduce((t, r) => {
      (Object.keys(t) as (keyof typeof t)[]).forEach((k) => (t[k] += r[k]));
      return t;
    }, zero());

    return { rows, totals: { ...totals, codeApprovalRate: rate(totals.codesApproved, totals.codesRejected) } };
  }

  async facilitySummaryReport(rawQuery: unknown) {
    return ok(await this.facilitySummary(facilitySummaryQuerySchema.parse(rawQuery)));
  }

  async facilitySummaryTable(rawQuery: unknown) {
    const query = facilitySummaryQuerySchema.parse(rawQuery);
    const { rows, totals } = await this.facilitySummary(query);
    const figures = (r: typeof totals) => [
      r.codesRequested, r.codesApproved, r.codesRejected, r.codesPending, r.codeApprovalRate, r.codesReceived,
      r.claimsSubmitted, r.claimsApproved, r.claimsRejected, r.claimsAmount, r.approvedAmount, r.paidAmount,
    ];
    const lines: (string | number | null)[][] = [
      ["Month", "Facility", "Facility code", "Codes requested", "Codes approved", "Codes rejected", "Codes pending", "Code approval %", "Codes received", "Claims submitted", "Claims approved", "Claims rejected", "Claimed (NGN)", "Approved (NGN)", "Paid (NGN)"],
      ...rows.map((r) => [r.month, r.facilityName, r.facilityCode, ...figures(r)]),
      ["Total", "", "", ...figures(totals)],
    ];

    const window = query.from || query.to ? `${DAY(query.from ?? null) || "…"} to ${DAY(query.to ?? null) || "now"}` : "All time";
    return {
      lines,
      base: `facility-monthly-summary-${new Date().toISOString().slice(0, 10)}`,
      title: "Facility monthly summary",
      subtitle: [window, query.facilityId && `Facility ${query.facilityId}`].filter(Boolean).join("  ·  "),
      columns: ["Month", "Facility", "Codes requested", "Codes approved", "Codes rejected", "Codes pending", "Code approval %", "Codes received", "Claims submitted", "Claims approved", "Claims rejected", "Claimed (NGN)", "Approved (NGN)", "Paid (NGN)"],
    };
  }
}

export default new ReportController();
