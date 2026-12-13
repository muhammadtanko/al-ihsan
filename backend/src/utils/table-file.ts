import type { Response } from "express";
import { toCsv } from "./csv";
import { badRequest } from "./errors";
import { PDF_ROW_LIMIT, renderPdf } from "./pdf";

export type Cell = string | number | null;
export type ReportFormat = "csv" | "pdf";

export const formatOf = (value: unknown): ReportFormat => (value === "pdf" ? "pdf" : "csv");

export interface TableFile {
  format: ReportFormat;
  base: string; // the file name without its extension
  title: string;
  subtitle?: string;
  lines: Cell[][]; // headings first; after an empty line, summary figures
  columns?: string[]; // for the PDF only: the columns that fit on a page
  by: string; // who is exporting, printed on the PDF
}

export interface Built {
  filename: string;
  contentType: string;
  body: string | Buffer;
}

// Makes one report as a spreadsheet (CSV) or a document (PDF). Both come from the same rows.
export async function buildTable(file: TableFile): Promise<Built> {
  const filename = `${file.base}.${file.format}`;
  if (file.format === "csv") return { filename, contentType: "text/csv; charset=utf-8", body: toCsv(file.lines) };
  const split = file.lines.findIndex((l, i) => i > 0 && l.length === 0);
  const count = (split === -1 ? file.lines.length : split) - 1;
  if (count > PDF_ROW_LIMIT) {
    throw badRequest(`That is ${count} rows, too many for a PDF (the limit is ${PDF_ROW_LIMIT}). Narrow the filters, or export a CSV.`);
  }
  const body = await renderPdf({ title: file.title, subtitle: file.subtitle, lines: file.lines, columns: file.columns, generatedBy: file.by });
  return { filename, contentType: "application/pdf", body };
}

export function sendBuilt(res: Response, built: Built) {
  res.setHeader("Content-Type", built.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${built.filename}"`);
  res.send(built.body);
}
