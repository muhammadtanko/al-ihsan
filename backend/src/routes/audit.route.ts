import { Router } from "express";
import auditController from "../controllers/audit.controller";
import { authenticate, requireRole, requireScreen } from "../middlewares/auth.middleware";
import { handle } from "../utils/http";
import { buildTable, formatOf, sendBuilt } from "../utils/table-file";
import { recordAudit } from "../utils/audit";

export default () => {
  const api = Router();
  // Administrators only — the page can't be granted to anyone else, and the role is checked too.
  api.use(authenticate, requireScreen("audit"), requireRole("administrator"));

  api.get("/options", handle(() => auditController.options()));

  // Search the trail (JSON), or `format=csv` to export what the filters match.
  api.get("/", async (req, res, next) => {
    try {
      if (req.query.format === "csv" || req.query.format === "pdf") {
        const { count, ...table } = await auditController.table(req.query);
        const format = formatOf(req.query.format);
        const built = await buildTable({ ...table, format, by: req.user!.name });
        await recordAudit(req, {
          action: "audit.export",
          entityType: "audit",
          summary: `Exported ${count} audit log ${count === 1 ? "entry" : "entries"} as ${format.toUpperCase()}`,
          metadata: { format, filters: { ...req.query, format: undefined } },
        });
        sendBuilt(res, built);
        return;
      }
      await handle(() => auditController.list(req.query))(req, res, next);
    } catch (err) {
      next(err);
    }
  });

  return api;
};
