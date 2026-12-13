import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { errorMessage, http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "../components/Toast";
import { fmtN } from "../data/utils";
import { ExportButton, type ExportDataset } from "../components/ExportButton";
import { FilterSelect } from "../components/Filters";
import { Input, ModuleHeader, Panel, Table, Td, Th } from "../components/blueprint";
import type { ScreenId } from "../types";
import { ExportMenu, type ExportFormat } from "../components/ExportMenu";

interface Figures {
  codesRequested: number;
  codesApproved: number;
  codesRejected: number;
  codesPending: number;
  codesReceived: number;
  codeApprovalRate: number | null;
  claimsSubmitted: number;
  claimsApproved: number;
  claimsRejected: number;
  claimsAmount: number;
  approvedAmount: number;
  paidAmount: number;
}
interface Summary {
  rows: (Figures & { month: string; facilityId: string; facilityName: string; facilityCode: string })[];
  totals: Figures;
}

// Every full-data export, with the page that grants it.
const DOWNLOADS: { dataset: ExportDataset; label: string; screens: ScreenId[] }[] = [
  { dataset: "requests", label: "Pre authorisation code requests", screens: ["requests", "queue", "dashboard"] },
  { dataset: "claims", label: "Claims", screens: ["claims", "queue", "dashboard"] },
  { dataset: "enrollees", label: "Enrollees", screens: ["enrollees"] },
  { dataset: "facilities", label: "Facilities", screens: ["facilities"] },
  { dataset: "users", label: "Users / staff", screens: ["hr"] },
  { dataset: "reviewers", label: "Medical officer performance", screens: ["dashboard"] },
  { dataset: "payments-due", label: "Payments due, by facility", screens: ["payments"] },
  { dataset: "payment-claims", label: "Claims awaiting payment (detail)", screens: ["payments"] },
  { dataset: "payments-made", label: "Payments made", screens: ["payments"] },
  { dataset: "activities", label: "Activities", screens: ["activities"] },
  { dataset: "documents", label: "Documents (the ones you can see)", screens: ["documents"] },
  { dataset: "investigations", label: "Investigation price list", screens: ["investigation-prices", "price-list"] },
  { dataset: "deliveries", label: "Message delivery log", screens: ["notifications"] },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const monthValue = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
// The first moment of a "YYYY-MM" month, `offset` months on, in the viewer's own time.
const monthStart = (m: string, offset = 0) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + offset, 1).toISOString();

export default function ReportsPage() {
  const { screens } = useConsoleAuth();
  const { facilities } = useConsoleData();
  const { toast } = useToast();
  const now = new Date();
  const [from, setFrom] = useState(() => monthValue(new Date(now.getFullYear(), now.getMonth() - 5, 1)));
  const [to, setTo] = useState(() => monthValue(now));
  const [facilityId, setFacilityId] = useState("");
  const [exporting, setExporting] = useState(false);

  const params = new URLSearchParams({ tz: String(now.getTimezoneOffset()) });
  if (from) params.set("from", monthStart(from));
  if (to) params.set("to", monthStart(to, 1));
  if (facilityId) params.set("facilityId", facilityId);
  const path = `/report/facility-summary?${params}`;
  const backwards = !!from && !!to && from > to;

  const { data, isLoading, error } = useQuery({
    queryKey: ["console", "report", "facility-summary", path],
    queryFn: () => http.get<Summary>(path),
    enabled: !backwards,
    placeholderData: keepPreviousData,
  });
  const rows = backwards ? [] : (data?.rows ?? []);
  const totals = data?.totals;

  const exportSummary = async (format: ExportFormat) => {
    setExporting(true);
    try {
      await http.download(`${path}&format=${format}`, `facility-monthly-summary.${format}`);
      toast(`${format.toUpperCase()} exported — check your downloads.`);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const rate = (r: number | null) => (r === null ? "—" : `${r}%`);
  const cells = (r: Figures) => (
    <>
      <Td right>{r.codesRequested}</Td>
      <Td right className="text-green-700">{r.codesApproved}</Td>
      <Td right className="text-red-700">{r.codesRejected}</Td>
      <Td right>{r.codesPending}</Td>
      <Td right>{rate(r.codeApprovalRate)}</Td>
      <Td right>{r.codesReceived}</Td>
      <Td right className="border-l border-black/10">{r.claimsSubmitted}</Td>
      <Td right className="whitespace-nowrap">{fmtN(r.claimsAmount)}</Td>
      <Td right className="whitespace-nowrap">{fmtN(r.approvedAmount)}</Td>
      <Td right className="whitespace-nowrap">{fmtN(r.paidAmount)}</Td>
    </>
  );
  const downloads = DOWNLOADS.filter((d) => d.screens.some((s) => screens.includes(s)));

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="16"
        title="Reports"
        description="Codes and claims for each facility, month by month — and a download of every dataset you have access to."
        action={
<ExportMenu label="Export summary" variant="primary" busy={exporting} disabled={rows.length === 0} onExport={(f) => void exportSummary(f)} />
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col text-[11px] uppercase tracking-wide text-gray-500">
            From month
            <Input type="month" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 !w-44" />
          </label>
          <label className="flex flex-col text-[11px] uppercase tracking-wide text-gray-500">
            To month
            <Input type="month" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 !w-44" invalid={backwards} />
          </label>
          <FilterSelect label="Facility" all="All facilities" value={facilityId} onChange={setFacilityId} options={facilities.map((f) => ({ value: f.id, label: f.name }))} className="w-64" />
        </div>
      </Panel>

      <Panel className="p-3">
        <h3 className="text-base mt-1 mb-2 text-[#2E324D]">Facility monthly summary</h3>
        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {backwards ? "The first month is after the last one." : error ? error.message : isLoading ? "Working it out…" : "No codes or claims in these months."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Month</Th>
                <Th>Facility</Th>
                <Th right>Codes requested</Th>
                <Th right>Approved</Th>
                <Th right>Rejected</Th>
                <Th right>Pending</Th>
                <Th right>Approval</Th>
                <Th right>Codes received</Th>
                <Th right>Claims</Th>
                <Th right>Claimed</Th>
                <Th right>Approved</Th>
                <Th right>Paid</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.month}-${r.facilityId}`} className="border-b border-black/5">
                  <Td className="whitespace-nowrap">{monthName(r.month)}</Td>
                  <Td className="font-medium min-w-[160px]">{r.facilityName}</Td>
                  {cells(r)}
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr className="border-t-2 border-[#2E324D]/20 font-bold text-[#2E324D]">
                  <Td>Total</Td>
                  <Td>{""}</Td>
                  {cells(totals)}
                </tr>
              </tfoot>
            )}
          </Table>
        )}
        <p className="text-[11px] text-gray-500 mt-2">
          Counted by the month each request or claim was created. “Codes requested” belongs to the referring facility, “received” to the receiving one;
          “Approved” claims include those already paid.
        </p>
      </Panel>

      <Panel className="p-3">
        <h3 className="text-base mt-1 mb-1 text-[#2E324D]">Full data downloads</h3>
        <p className="text-[11px] text-gray-500 mb-2">
          Each file holds every record. To export a filtered list, use the Export button on that page. Transactions, Approved Claims and the Audit Log have their own.
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {downloads.map((d) => (
            <li key={d.dataset} className="flex items-center justify-between gap-3 border border-black/10 px-3 py-2">
              <span className="text-sm text-[#2E324D]">{d.label}</span>
              <ExportButton dataset={d.dataset} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
