import { useState } from "react";
import { Download } from "lucide-react";
import { errorMessage, http } from "../../lib/http";
import { useToast } from "./Toast";
import { Button } from "./blueprint";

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
  | "access";

// Downloads a dataset as CSV. Pass `ids` to export exactly the rows on screen
// (filters and search applied); leave it out for everything.
export function ExportButton({
  dataset,
  ids,
  filters,
  label = "Export CSV",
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

  const run = async () => {
    setBusy(true);
    try {
      await http.download(`/export/${dataset}`, `${dataset}.csv`, { ids, params, filters: filters?.slice(0, 300) || undefined });
      toast("Report exported — check your downloads.");
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button onClick={run} loading={busy} disabled={ids !== undefined && ids.length === 0}>
      {!busy && <Download size={15} />} {busy ? "Exporting…" : label}
    </Button>
  );
}
