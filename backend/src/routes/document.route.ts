import { Router } from "express";
import documentController from "../controllers/document.controller";
import { authenticate, requireRole, requireScreen } from "../middlewares/auth.middleware";
import { uploadDocumentFiles } from "../middlewares/document.middleware";
import { recordAudit } from "../utils/audit";
import { handle, param } from "../utils/http";

// Documents shared with staff. Anyone with the page reads what is shared with them;
// administrators and HR staff upload; whoever uploaded a document (or an administrator) manages it.
export default () => {
  const api = Router();
  api.use(authenticate, requireScreen("documents"));

  api.get("/", handle((req) => documentController.list(req.user!)));

  const uploaders = requireRole("administrator", "hr-staff");
  api.get("/people", uploaders, handle(() => documentController.people()));

  api.post(
    "/",
    uploaders,
    uploadDocumentFiles,
    handle(
      (req) => documentController.create(req.body, req.files as Express.Multer.File[] | undefined, req.user!),
      (_req, d) => ({
        action: "document.upload",
        entityType: "document",
        entityId: d.id,
        summary: `Uploaded document ${d.id}: ${d.title} (${d.files.length} ${d.files.length === 1 ? "file" : "files"}), shared with ${d.audience === "everyone" ? "all staff" : `${d.recipients.length} selected ${d.recipients.length === 1 ? "person" : "people"}`}`,
        metadata: { category: d.category, audience: d.audience, recipients: d.recipients.map((r) => r.id) },
      }),
    ),
  );

  api.patch(
    "/:id",
    handle(
      (req) => documentController.update(param(req, "id"), req.body, req.user!),
      (_req, d) => ({
        action: "document.update",
        entityType: "document",
        entityId: d.id,
        summary: `Changed document ${d.id}: ${d.title} — now shared with ${d.audience === "everyone" ? "all staff" : `${d.recipients.length} selected ${d.recipients.length === 1 ? "person" : "people"}`}`,
        metadata: { audience: d.audience, recipients: d.recipients.map((r) => r.id) },
      }),
    ),
  );

  api.delete(
    "/:id",
    handle(
      (req) => documentController.remove(param(req, "id"), req.user!),
      (_req, d) => ({ action: "document.delete", entityType: "document", entityId: d.id, summary: `Deleted document ${d.id}: ${d.title}` }),
    ),
  );

  api.get("/:id/file/:fileId", async (req, res, next) => {
    try {
      const file = await documentController.file(param(req, "id"), param(req, "fileId"), req.user!);
      await recordAudit(req, {
        action: "document.download",
        entityType: "document",
        entityId: param(req, "id"),
        summary: `Downloaded "${file.name}" from document ${param(req, "id")}: ${file.documentTitle}`,
      });
      res.download(file.location, file.name, (err) => err && next(err));
    } catch (err) {
      next(err);
    }
  });

  return api;
};
