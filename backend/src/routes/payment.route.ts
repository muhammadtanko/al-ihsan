import { Router } from "express";
import paymentController from "../controllers/payment.controller";
import { authenticate, requireRole, requireScreen } from "../middlewares/auth.middleware";
import { uploadFiles } from "../middlewares/upload.middleware";
import { naira } from "../utils/audit";
import { handle } from "../utils/http";

// What facilities are owed and what has been paid — for the finance officer.
export default () => {
  const api = Router();
  api.use(authenticate, requireScreen("payments"));

  api.get("/due", handle(() => paymentController.due()));
  api.get("/history", handle((req) => paymentController.history(req.query)));

  api.post(
    "/",
    requireRole("administrator", "finance-officer"),
    uploadFiles("proofs", 5),
    handle(
      (req) => paymentController.record(req.body, req.files as Express.Multer.File[] | undefined, req.user!),
      (_req, p) => ({
        action: "payment.record",
        entityType: "payment",
        entityId: p.id,
        summary: `Recorded payment ${p.id}: ${naira(p.amount)} to ${p.facilityName} for ${p.claimCount} ${p.claimCount === 1 ? "claim" : "claims"}${p.reference ? ` (ref ${p.reference})` : ""}`,
        metadata: { facilityId: p.facilityId, amount: p.amount, claims: p.claimIds, reference: p.reference },
      }),
    ),
  );

  return api;
};
