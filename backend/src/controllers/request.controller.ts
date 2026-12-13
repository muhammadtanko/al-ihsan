import type { CodeRequest, CodeRequestItem, CodeRequestNote, Prisma } from "@prisma/client";
import { prisma } from "../connections/prisma.conn";
import type { AuthUser } from "../middlewares/auth.middleware";
import { approveRequestSchema, decideReconsiderationSchema, newRequestSchema, reconsiderRequestSchema, rejectRequestSchema } from "../models/request.model";
import { badRequest, conflict, forbidden, notFound } from "../utils/errors";
import { created, ok } from "../utils/http";
import { nextSeq, pad } from "../utils/ids";
import { lookupKads } from "../utils/enrollment-lookup";
import { requestDto, requestItemDto } from "../utils/mappers";

type RequestRow = CodeRequest & { items: (CodeRequestItem & { notes?: CodeRequestNote[] })[] };

const include = { items: { orderBy: { position: "asc" as const }, include: { notes: { orderBy: { id: "asc" as const } } } } };
const DEFAULT_REASON = "Not clinically justified against the enrollee plan.";
const DEFAULT_REJECTION_AFTER_REVIEW = "Not justified, even with the additional clinical notes.";

// Pre-authorisation: Pending -> Under Review -> Approved | Rejected,
// plus whether the decision has been relayed to the facility.
class RequestController {
  private async many(rows: RequestRow[]) {
    const lookup = await lookupKads(rows.map((r) => r.kad));
    return rows.map((r) => ({ ...requestDto(r), verified: lookup.verified(r.kad) }));
  }

  private async one(row: RequestRow) {
    return (await this.many([row]))[0];
  }

  // Facility accounts only see requests their facility sent or is receiving the patient for.
  async list(user: AuthUser) {
    const own = user.role === "facility" ? user.facilityId ?? "none" : null;
    const requests = await prisma.codeRequest.findMany({
      where: own ? { OR: [{ refFacilityId: own }, { recvFacilityId: own }] } : {},
      include,
      orderBy: { createdAt: "desc" },
    });
    return ok(await this.many(requests));
  }

  // The authorisation codes a facility account can attach to a claim: approved
  // requests where this facility is the one receiving the patient.
  async approvedCodes(user: AuthUser) {
    if (user.role !== "facility" || !user.facilityId) return ok([]);
    const rows = await prisma.codeRequest.findMany({
      where: { status: "Approved", recvFacilityId: user.facilityId, code: { not: null } },
      include: { ...include, refFacility: true, plan: true },
      orderBy: { reviewedAt: "desc" },
    });
    // How many claims this facility has already raised against each code.
    const claims = await prisma.claim.findMany({
      where: { facilityId: user.facilityId, linked: { in: rows.map((r) => `${r.id} / ${r.code}`) } },
      select: { linked: true },
    });
    const claimed = new Map<string, number>();
    for (const c of claims) claimed.set(c.linked, (claimed.get(c.linked) ?? 0) + 1);
    return ok(
      rows.map((r) => ({
        id: r.id,
        code: r.code!,
        name: r.name,
        kad: r.kad,
        phone: r.phone,
        dx: r.dx,
        clinicalInvestigation: r.clinicalInvestigation,
        // What was approved on the code; rejected investigations are listed in `items`.
        proc: r.items.filter((i) => i.status === "Approved").map((i) => i.name).join(", ") || r.proc,
        items: r.items.map(requestItemDto),
        plan: r.plan.name,
        referredBy: r.refFacility.name,
        approvedAt: r.reviewedAt?.toISOString() ?? null,
        claims: claimed.get(`${r.id} / ${r.code}`) ?? 0,
      })),
    );
  }

  async create(body: unknown, user: AuthUser) {
    const parsed = newRequestSchema.parse(body);
    // A facility account always requests on its own behalf, whatever the form says.
    if (user.role === "facility" && !user.facilityId) {
      throw badRequest("This account isn't linked to a facility, so it can't submit pre authorisation code requests.");
    }
    const input = user.role === "facility" ? { ...parsed, refId: user.facilityId! } : parsed;
    const [plan, ref, recv] = await Promise.all([
      prisma.plan.findUnique({ where: { id: input.planId } }),
      prisma.facility.findUnique({ where: { id: input.refId } }),
      prisma.facility.findUnique({ where: { id: input.recvId } }),
    ]);
    if (!plan) throw badRequest("Select a valid insurance plan");
    if (!ref || !recv) throw badRequest("Select valid referring and receiving facilities");

    const wanted = input.items ?? [{ investigationId: undefined, name: input.proc }];
    const ids = wanted.flatMap((i) => (i.investigationId ? [i.investigationId] : []));
    const prices = await prisma.investigation.findMany({ where: { id: { in: ids } } });
    const lines = wanted.map((i) => {
      if (!i.investigationId) return { investigationId: null, name: i.name! };
      const inv = prices.find((p) => p.id === i.investigationId);
      if (!inv) throw badRequest(`Unknown investigation: ${i.investigationId}`);
      return { investigationId: inv.id, name: inv.service };
    });
    if (new Set(lines.map((l) => l.investigationId ?? l.name.toLowerCase())).size !== lines.length) {
      throw badRequest("The same investigation is listed twice");
    }

    const request = await prisma.$transaction(async (tx) => {
      const n = await nextSeq("CR", tx);
      return tx.codeRequest.create({
        data: {
          id: `CR-${n}`,
          name: input.name,
          kad: input.kad,
          phone: input.phone || "—",
          dx: input.dx,
          clinicalInvestigation: input.clinicalInvestigation,
          proc: lines.map((l) => l.name).join(", "),
          items: { create: lines.map((l, i) => ({ id: `CR-${n}-IT-${i + 1}`, position: i, ...l })) },
          planId: plan.id,
          refFacilityId: ref.id,
          recvFacilityId: recv.id,
          status: "Pending",
          createdBy: `${user.name} (${user.title})`,
          createdById: user.id,
        },
        include,
      });
    });
    return created(await this.one(request));
  }

  private async load(id: string) {
    const request = await prisma.codeRequest.findUnique({ where: { id }, include });
    if (!request) throw notFound("Pre authorisation code request not found");
    return request;
  }

  async startReview(id: string, user: AuthUser) {
    const request = await this.load(id);
    if (request.status !== "Pending") throw conflict("Only a pending request can be moved to review");
    const updated = await prisma.codeRequest.update({
      where: { id },
      data: { status: "Under Review", reviewedBy: user.name, reviewedById: user.id, reviewStartedAt: new Date() },
      include,
    });
    return ok(await this.one(updated));
  }

  // Approves all or some of the investigations. At least one must be approved; the
  // request then gets the next authorisation code from the sequence (000469, 000470 …).
  async approve(id: string, body: unknown, user: AuthUser) {
    const { items: decisions } = approveRequestSchema.parse(body ?? {});
    const updated = await prisma.$transaction(async (tx) => {
      const request = await tx.codeRequest.findUnique({ where: { id }, include });
      if (!request) throw notFound("Pre authorisation code request not found");
      if (request.status !== "Under Review") throw conflict("Only a request under review can be approved");

      const byId = new Map(decisions?.map((d) => [d.id, d]));
      if (decisions) {
        const known = new Set(request.items.map((i) => i.id));
        if (decisions.some((d) => !known.has(d.id)) || request.items.some((i) => !byId.has(i.id))) {
          throw badRequest("Give a decision for each investigation on this request");
        }
        if (decisions.every((d) => !d.approved)) throw badRequest("Nothing is approved — reject the request instead");
      }
      for (const item of request.items) {
        const decision = byId.get(item.id);
        const approved = decision?.approved ?? true;
        await tx.codeRequestItem.update({
          where: { id: item.id },
          data: { status: approved ? "Approved" : "Rejected", reason: approved ? null : decision?.reason || DEFAULT_REASON },
        });
      }

      const code = pad(await nextSeq("code", tx), 6);
      return tx.codeRequest.update({
        where: { id },
        data: { status: "Approved", code, reviewedBy: user.name, reviewedById: user.id, reviewedAt: new Date() },
        include,
      });
    });
    return ok(await this.one(updated));
  }

  // Rejects the request and every investigation on it.
  async reject(id: string, body: unknown, user: AuthUser) {
    const input = rejectRequestSchema.parse(body ?? {});
    const request = await this.load(id);
    if (request.status !== "Under Review") throw conflict("Only a request under review can be rejected");
    const own = new Map(input.items?.map((i) => [i.id, i.reason]));
    // The request's reason: the one given, else the per-investigation reasons put together.
    const combined = request.items.flatMap((i) => (own.get(i.id) ? [`${i.name}: ${own.get(i.id)}`] : [])).join("; ");
    const reason = input.reason || combined || DEFAULT_REASON;
    const updated = await prisma.$transaction(async (tx) => {
      for (const item of request.items) {
        await tx.codeRequestItem.update({ where: { id: item.id }, data: { status: "Rejected", reason: own.get(item.id) || reason } });
      }
      return tx.codeRequest.update({
        where: { id },
        data: { status: "Rejected", reason, reviewedBy: user.name, reviewedById: user.id, reviewedAt: new Date() },
        include,
      });
    });
    return ok(await this.one(updated));
  }

  // A facility asks for rejected investigations on a request it sent or receives to be looked at
  // again, with more clinical notes. The request keeps its number — and its code, if it has one —
  // so nothing new has to be requested.
  async requestReconsideration(id: string, body: unknown, user: AuthUser) {
    const input = reconsiderRequestSchema.parse(body);
    const own = user.facilityId;
    if (user.role !== "facility" || !own) throw forbidden("Only a facility can ask for a rejected investigation to be reconsidered");
    const request = await prisma.codeRequest.findFirst({ where: { id, OR: [{ refFacilityId: own }, { recvFacilityId: own }] }, include });
    if (!request) throw notFound("Code request not found");

    const chosen = input.itemIds.map((itemId) => {
      const item = request.items.find((i) => i.id === itemId);
      if (!item) throw badRequest("One of those investigations isn't on this request");
      if (item.final) throw conflict(`The rejection of "${item.name}" has been marked final and can't be sent back again`);
      if (item.status === "Reconsideration") throw conflict(`"${item.name}" is already waiting to be reconsidered`);
      if (item.status !== "Rejected") throw conflict(`"${item.name}" wasn't rejected, so there is nothing to reconsider`);
      return item;
    });
    if (new Set(input.itemIds).size !== input.itemIds.length) throw badRequest("An investigation is listed twice");

    const updated = await prisma.$transaction(async (tx) => {
      for (const item of chosen) {
        await tx.codeRequestItem.update({ where: { id: item.id }, data: { status: "Reconsideration", round: { increment: 1 } } });
        await tx.codeRequestNote.create({ data: { itemId: item.id, kind: "Facility notes", text: input.notes, by: user.name, byId: user.id } });
      }
      return tx.codeRequest.findUniqueOrThrow({ where: { id }, include });
    });
    return ok(await this.one(updated));
  }

  // A medical officer (or administrator) decides the investigations that were sent back. Approving
  // one on a request that had no code yet issues the code on that same request.
  async decideReconsideration(id: string, body: unknown, user: AuthUser) {
    const input = decideReconsiderationSchema.parse(body);
    if (new Set(input.items.map((i) => i.id)).size !== input.items.length) throw badRequest("An investigation is listed twice");
    const updated = await prisma.$transaction(async (tx) => {
      const request = await tx.codeRequest.findUnique({ where: { id }, include });
      if (!request) throw notFound("Code request not found");

      for (const decision of input.items) {
        const item = request.items.find((i) => i.id === decision.id);
        if (!item) throw badRequest("One of those investigations isn't on this request");
        if (item.status !== "Reconsideration") throw conflict(`"${item.name}" isn't waiting to be reconsidered`);
        const approve = decision.decision === "approve";
        await tx.codeRequestItem.update({
          where: { id: item.id },
          data: {
            status: approve ? "Approved" : "Rejected",
            reason: approve ? null : decision.comment || DEFAULT_REJECTION_AFTER_REVIEW,
            final: approve ? false : !!decision.final,
          },
        });
        const text = approve
          ? `Approved${decision.comment ? `: ${decision.comment}` : ""}`
          : `Rejected${decision.final ? " (final)" : ""}${decision.comment ? `: ${decision.comment}` : ""}`;
        await tx.codeRequestNote.create({ data: { itemId: item.id, kind: "Reconsideration decision", text, by: user.name, byId: user.id } });
      }

      const items = await tx.codeRequestItem.findMany({ where: { requestId: id } });
      const anyApproved = items.some((i) => i.status === "Approved");
      const data: Prisma.CodeRequestUpdateInput = { sent: "Not sent" }; // the facility has to be told the outcome
      if (anyApproved && !request.code) {
        // Nothing was approved before, so there is no code yet: issue it now, on this request.
        Object.assign(data, {
          status: "Approved",
          code: pad(await nextSeq("code", tx), 6),
          reason: null,
          reviewedBy: user.name,
          reviewer: { connect: { id: user.id } },
          reviewedAt: new Date(),
        });
      } else if (!anyApproved && !items.some((i) => i.status === "Reconsideration")) {
        data.reason = items.map((i) => (i.reason ? `${i.name}: ${i.reason}` : i.name)).join("; ");
      }
      await tx.codeRequest.update({ where: { id }, data });
      return tx.codeRequest.findUniqueOrThrow({ where: { id }, include });
    });
    return ok(await this.one(updated));
  }

  // Records that the decision was relayed to the facility (manual WhatsApp channel).
  async markSent(id: string) {
    const request = await this.load(id);
    if (request.status !== "Approved" && request.status !== "Rejected") {
      throw conflict("There is no decision to send yet");
    }
    if (request.sent !== "Not sent") throw conflict("This response has already been marked as sent");

    const facility = await prisma.facility.findUnique({ where: { id: request.recvFacilityId } });
    const [updated] = await prisma.$transaction([
      prisma.codeRequest.update({ where: { id }, data: { sent: "Sent — manual" }, include }),
      prisma.delivery.create({
        data: {
          to: `${facility?.phone ?? "—"} (facility)`,
          channel: "WhatsApp",
          template: request.status === "Approved" ? "Code approved" : "Code rejected",
          status: "Sent — manual",
        },
      }),
    ]);
    return ok(await this.one(updated));
  }
}

export default new RequestController();
