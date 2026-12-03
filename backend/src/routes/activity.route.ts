import { Router } from "express";
import activityController from "../controllers/activity.controller";
import { filesOf, uploadActivityFiles } from "../middlewares/activity.middleware";
import { authenticate, requireRole, requireScreen } from "../middlewares/auth.middleware";
import { recordAudit } from "../utils/audit";
import { handle, param } from "../utils/http";

export default () => {
  const api = Router();
  api.use(authenticate, requireScreen("activities"));

  api.get("/", handle(() => activityController.list()));

  api.post(
    "/",
    uploadActivityFiles,
    handle(
      (req) => activityController.create(req.body, filesOf(req), req.user!),
      (_req, a) => ({
        action: "activity.create",
        entityType: "activity",
        entityId: a.id,
        summary: `Registered activity ${a.id}: ${a.title} (${a.files.length} ${a.files.length === 1 ? "file" : "files"})`,
      }),
    ),
  );

  api.post(
    "/:id/files",
    uploadActivityFiles,
    handle(
      (req) => activityController.addFiles(param(req, "id"), filesOf(req)),
      (_req, a) => ({ action: "activity.files_add", entityType: "activity", entityId: a.id, summary: `Added ${a.added} file(s) to activity ${a.id}: ${a.title}` }),
    ),
  );

  // Pictures are shown on screen; reports download under their own names.
  api.get("/:id/file/:fileId", async (req, res, next) => {
    try {
      const file = await activityController.file(param(req, "id"), param(req, "fileId"));
      if (file.kind === "image") {
        res.sendFile(file.location, { headers: { "Content-Type": file.mime, "Cache-Control": "private, max-age=300" } }, (err) => err && next(err));
        return;
      }
      await recordAudit(req, {
        action: "activity.report_download",
        entityType: "activity",
        entityId: file.activityId,
        summary: `Downloaded the report "${file.name}" from activity ${file.activityId}`,
      });
      res.download(file.location, file.name, (err) => err && next(err));
    } catch (err) {
      next(err);
    }
  });

  api.delete(
    "/:id/file/:fileId",
    handle(
      (req) => activityController.removeFile(param(req, "id"), param(req, "fileId"), req.user!),
      (_req, a) => ({ action: "activity.file_remove", entityType: "activity", entityId: a.id, summary: `Removed "${a.removed}" from activity ${a.id}: ${a.title}` }),
    ),
  );

  api.delete(
    "/:id",
    requireRole("administrator"),
    handle(
      (req) => activityController.remove(param(req, "id")),
      (_req, a) => ({ action: "activity.remove", entityType: "activity", entityId: a.id, summary: `Deleted activity ${a.id}: ${a.title}` }),
    ),
  );

  return api;
};
