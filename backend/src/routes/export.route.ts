import express, { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middlewares/auth.middleware";
import { recordAudit } from "../utils/audit";
import { forbidden, notFound } from "../utils/errors";
import { DATASETS } from "../utils/export-datasets";
import { buildTable, formatOf, sendBuilt } from "../utils/table-file";

const bodySchema = z.object({
  // The records to include, in this order — what the page is showing. Left out: everything.
  ids: z.array(z.string()).max(50_000).optional(),
  // A readable note of the filters in use, kept in the audit trail.
  filters: z.string().trim().max(300).optional(),
  params: z.record(z.string()).optional(),
});

// POST /export/:dataset -> CSV. A POST so that a long list of ids fits.
export default () => {
  const api = Router();
  api.use(express.json({ limit: "2mb" }), authenticate);

  api.post("/:dataset", async (req, res, next) => {
    try {
      const name = String(req.params.dataset);
      const dataset = Object.prototype.hasOwnProperty.call(DATASETS, name) ? DATASETS[name] : undefined;
      if (!dataset) throw notFound("There is no such report");
      if (!dataset.screens.some((s) => req.user!.screens.includes(s))) {
        throw forbidden("Your account hasn't been given access to this page");
      }
      const { ids, filters, params } = bodySchema.parse(req.body ?? {});
      const sheet = await dataset.build(req.user!, params ?? {});
      const byId = new Map(sheet.rows.map((r) => [r.id, r]));
      const rows = ids ? ids.flatMap((id) => byId.get(id) ?? []) : sheet.rows;
      const format = formatOf(req.query.format);
      const built = await buildTable({
        format,
        base: `${dataset.label}-${new Date().toISOString().slice(0, 10)}`,
        title: dataset.title,
        subtitle: filters || undefined,
        lines: [sheet.header, ...rows.map((r) => r.cells)],
        columns: dataset.pdfColumns,
        by: req.user!.name,
      });

      await recordAudit(req, {
        action: "report.export",
        entityType: "report",
        summary: `Exported ${rows.length} ${rows.length === 1 ? "row" : "rows"} of ${dataset.label.replace(/-/g, " ")} as ${format.toUpperCase()}${filters ? ` (${filters})` : ""}`,
        metadata: { dataset: name, rows: rows.length, filters: filters ?? null, format },
      });
      sendBuilt(res, built);
    } catch (err) {
      next(err);
    }
  });

  return api;
};
