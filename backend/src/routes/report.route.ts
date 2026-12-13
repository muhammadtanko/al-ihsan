import { Router } from "express";
import reportController from "../controllers/report.controller";
import { authenticate, requireScreen } from "../middlewares/auth.middleware";
import { recordAudit } from "../utils/audit";
import { handle } from "../utils/http";
import { buildTable, formatOf, sendBuilt } from "../utils/table-file";

export default () => {
  const api = Router();
  api.use(authenticate);

  api.get("/approved-claims", requireScreen("approved-claims"), async (req, res, next) => {
    try {
      if (req.query.format === "csv" || req.query.format === "pdf") {
        const table = await reportController.approvedClaimsTable(req.query);
        const format = formatOf(req.query.format);
        const built = await buildTable({ ...table, format, by: req.user!.name });
        await recordAudit(req, {
          action: "report.export",
          entityType: "report",
          summary: `Exported the approved-claims report as ${format.toUpperCase()} (${table.base}.${format})`,
          metadata: { format, filters: { ...req.query, format: undefined } },
        });
        sendBuilt(res, built);
        return;
      }
      await handle(() => reportController.approvedClaimsReport(req.query))(req, res, next);
    } catch (err) {
      next(err);
    }
  });

  api.get("/transactions", requireScreen("transactions"), async (req, res, next) => {
    try {
      if (req.query.format === "csv" || req.query.format === "pdf") {
        const table = await reportController.transactionsTable(req.query);
        const format = formatOf(req.query.format);
        const built = await buildTable({ ...table, format, by: req.user!.name });
        await recordAudit(req, {
          action: "report.export",
          entityType: "report",
          summary: `Exported the transactions report as ${format.toUpperCase()} (${table.base}.${format})`,
          metadata: { format, filters: { ...req.query, format: undefined } },
        });
        sendBuilt(res, built);
        return;
      }
      await handle(() => reportController.transactionsReport(req.query))(req, res, next);
    } catch (err) {
      next(err);
    }
  });

  api.get("/facility-summary", requireScreen("reports"), async (req, res, next) => {
    try {
      if (req.query.format === "csv" || req.query.format === "pdf") {
        const table = await reportController.facilitySummaryTable(req.query);
        const format = formatOf(req.query.format);
        const built = await buildTable({ ...table, format, by: req.user!.name });
        await recordAudit(req, {
          action: "report.export",
          entityType: "report",
          summary: `Exported the facility monthly summary as ${format.toUpperCase()} (${table.base}.${format})`,
          metadata: { format, filters: { ...req.query, format: undefined } },
        });
        sendBuilt(res, built);
        return;
      }
      await handle(() => reportController.facilitySummaryReport(req.query))(req, res, next);
    } catch (err) {
      next(err);
    }
  });

  return api;
};
