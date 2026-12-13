import { Router } from "express";
import requestController from "../controllers/request.controller";
import { authenticate, requireRole, requireScreen } from "../middlewares/auth.middleware";
import { handle, param } from "../utils/http";

export default () => {
  const api = Router();
  api.use(authenticate);

  api.get("/", requireScreen("requests", "queue", "dashboard"), handle((req) => requestController.list(req.user!)));

  // Facility accounts: the approved codes they can link to a claim.
  api.get("/codes", requireScreen("facility-portal"), handle((req) => requestController.approvedCodes(req.user!)));

  // Desk officers (and administrators) record requests relayed from facilities;
  // facility accounts can also send their own.
  api.post(
    "/",
    requireScreen("requests"),
    requireRole("administrator", "desk-officer", "facility"),
    handle(
      (req) => requestController.create(req.body, req.user!),
      (_req, r) => ({
        action: "request.create",
        entityType: "request",
        entityId: r.id,
        summary: `Created pre authorisation code request ${r.id} for ${r.name} (${r.kad}) — ${r.proc}`,
        metadata: { referringFacilityId: r.refId, receivingFacilityId: r.recvId },
      }),
    ),
  );

  // Clinical review is for medical officers (and administrators).
  const review = [requireScreen("queue"), requireRole("administrator", "medical-officer")];
  api.post(
    "/:id/start-review",
    ...review,
    handle(
      (req) => requestController.startReview(param(req, "id"), req.user!),
      (_req, r) => ({ action: "request.start_review", entityType: "request", entityId: r.id, summary: `Started review of pre authorisation code request ${r.id} (${r.name})` }),
    ),
  );
  api.post(
    "/:id/approve",
    ...review,
    handle(
      (req) => requestController.approve(param(req, "id"), req.body, req.user!),
      (_req, r) => ({
        action: "request.approve",
        entityType: "request",
        entityId: r.id,
        summary: `Approved pre authorisation code request ${r.id} for ${r.name} — code ${r.code}${
          r.items.some((i) => i.status === "Rejected")
            ? ` (${r.items.filter((i) => i.status === "Approved").length} of ${r.items.length} investigations; rejected: ${r.items.filter((i) => i.status === "Rejected").map((i) => i.name).join(", ")})`
            : ""
        }`,
        metadata: {
          code: r.code,
          approved: r.items.filter((i) => i.status === "Approved").map((i) => i.name),
          rejected: r.items.filter((i) => i.status === "Rejected").map((i) => i.name),
        },
      }),
    ),
  );
  api.post(
    "/:id/reject",
    ...review,
    handle(
      (req) => requestController.reject(param(req, "id"), req.body, req.user!),
      (_req, r) => ({
        action: "request.reject",
        entityType: "request",
        entityId: r.id,
        summary: `Rejected pre authorisation code request ${r.id} for ${r.name}: ${r.reason ?? "no reason given"}`,
        metadata: { reason: r.reason },
      }),
    ),
  );

  // A facility sends rejected investigations back with extra clinical notes, instead of requesting a new code.
  api.post(
    "/:id/reconsideration",
    requireScreen("requests"),
    requireRole("facility"),
    handle(
      (req) => requestController.requestReconsideration(param(req, "id"), req.body, req.user!),
      (req, r) => ({
        action: "request.reconsider_request",
        entityType: "request",
        entityId: r.id,
        summary: `Asked for reconsideration on code request ${r.id} (${r.name}): ${r.items.filter((i) => ((req.body as { itemIds?: string[] })?.itemIds ?? []).includes(i.id)).map((i) => i.name).join(", ")}`,
        metadata: { itemIds: (req.body as { itemIds?: string[] })?.itemIds ?? [] },
      }),
    ),
  );
  // The medical officer's decision on what was sent back.
  api.post(
    "/:id/reconsideration/decide",
    ...review,
    handle(
      (req) => requestController.decideReconsideration(param(req, "id"), req.body, req.user!),
      (req, r) => {
        const decisions = ((req.body as { items?: { id: string; decision: string; final?: boolean }[] })?.items ?? []);
        const named = (d: string) => decisions.filter((x) => x.decision === d).map((x) => r.items.find((i) => i.id === x.id)?.name ?? x.id);
        return {
          action: "request.reconsider_decide",
          entityType: "request",
          entityId: r.id,
          summary: `Decided the reconsideration on code request ${r.id} (${r.name}): approved ${named("approve").join(", ") || "none"}; rejected ${named("reject").join(", ") || "none"}${r.code ? ` — code ${r.code}` : ""}`,
          metadata: { decisions },
        };
      },
    ),
  );

  // Relaying the decision to the facility is the desk's job, not the facility's.
  api.post(
    "/:id/sent",
    requireScreen("requests", "queue"),
    requireRole("administrator", "desk-officer", "medical-officer"),
    handle(
      (req) => requestController.markSent(param(req, "id")),
      (_req, r) => ({ action: "request.mark_sent", entityType: "request", entityId: r.id, summary: `Marked the response for pre authorisation code request ${r.id} as sent to the facility` }),
    ),
  );

  return api;
};
