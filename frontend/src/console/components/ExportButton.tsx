import { useState } from "react";
import { errorMessage, http } from "../../lib/http";
import { useToast } from "./Toast";
import { ExportMenu, type ExportFormat } from "./ExportMenu";

export type ExportDataset =
  | "requests"
  | "claims"
  | "enrollees"
  | "facilities"
  | "users"
  | "activities"
  | "investigations"
  | "deliveries"
  | "reviewers"
  | "access"
  | "payments-due"
  | "payment-claims"
  | "payments-made"
  | "documents";

// Downloads a dataset as a CSV or a PDF. Pass `ids` to export exactly the rows on
// screen (filters and search applied); leave it out for everything.
export function ExportButton({
  dataset,
  ids,
  filters,
  label = "Export",
  params,
}: {
  dataset: ExportDataset;
  ids?: string[];
  filters?: string; // what is being shown, noted in the audit log
  label?: string;
  params?: Record<string, string>; // e.g. a date window, for datasets that take one
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const run = async (format: ExportFormat) => {
    setBusy(true);
    try {
      await http.download(`/export/${dataset}?format=${format}`, `${dataset}.${format}`, { ids, params, filters: filters?.slice(0, 300) || undefined });
      toast(`${format.toUpperCase()} exported — check your downloads.`);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return <ExportMenu label={label} busy={busy} disabled={ids !== undefined && ids.length === 0} onExport={(f) => void run(f)} />;
}
