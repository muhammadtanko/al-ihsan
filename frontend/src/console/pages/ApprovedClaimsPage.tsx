import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Paperclip } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { approvedClaimsQuery, useApprovedClaimsReport, type ApprovedClaimsFilters } from "../data/hooks";
import { periodLabel, periodRange, shiftPeriod, startOfPeriod, type PeriodMode } from "../data/period";
import { fmtDay, fmtN, statusTone } from "../data/utils";
import { errorMessage, http } from "../../lib/http";
import { useToast } from "../components/Toast";
import { Button, ModuleHeader, Panel, Select, Table, Tag, Td, Th } from "../components/blueprint";
import { ClaimDetailModal } from "../components/dialogs";
import { FilterSelect, SearchFilter, useDebounced } from "../components/Filters";

const MODES: { value: PeriodMode; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "all", label: "All time" },
];

function StatCard({ label, value, meta }: { label: string; value: string | number; meta: string }) {
  return (
    <Panel className="p-3">
      <span className="text-[10px] uppercase tracking-wide text-[#5d7416]">{label}</span>
      <div className="text-2xl font-semibold text-[#2E324D] leading-none mt-1">{value}</div>
      <span className="text-[11px] text-gray-500">{meta}</span>
    </Panel>
  );
}

export default function ApprovedClaimsPage() {
  const { facilities, claimView } = useConsoleData();
  const { user } = useConsoleAuth();
  const { toast } = useToast();

  const [mode, setMode] = useState<PeriodMode>("month");
  const [start, setStart] = useState(() => startOfPeriod("month", new Date()));
  const [facilityId, setFacilityId] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState<"" | "Approved" | "Paid">("");
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());

  const range = periodRange(mode, start);
  const filters = useMemo<ApprovedClaimsFilters>(
    () => ({
      from: range?.from.toISOString(),
      to: range?.to.toISOString(),
      facilityId: facilityId || undefined,
      status: status || undefined,
      q: q || undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, start.getTime(), facilityId, status, q],
  );
  const { data, isLoading, isFetching, error } = useApprovedClaimsReport(filters);

  const changeMode = (next: PeriodMode) => {
    setMode(next);
    if (next !== "all") setStart(startOfPeriod(next, new Date()));
  };
  const currentStart = mode === "all" ? null : startOfPeriod(mode, new Date());
  const atCurrent = !currentStart || start.getTime() >= currentStart.getTime();

  const exportCsv = async () => {
    setExporting(true);
    try {
      await http.download(approvedClaimsQuery(filters, "csv"), "approved-claims.csv");
      toast("Report exported — check your downloads.");
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const rows = data?.rows ?? [];
  const totals = data?.totals;
  const scope = [periodLabel(mode, start), facilityId ? facilities.find((f) => f.id === facilityId)?.name : "all facilities"]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="13"
        title="Approved Claims"
        description="Every claim a medical officer has approved — paid or still awaiting payment — with the total amount approved. Filter by week, month or facility, and export the result."
        action={
          <Button variant="primary" onClick={exportCsv} disabled={exporting || !data || rows.length === 0}>
            <Download size={15} /> {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Approved in</div>
            <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label="Period">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => changeMode(m.value)}
                  aria-pressed={mode === m.value}
                  className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                    mode === m.value ? "bg-[#2E324D] text-white" : "bg-white text-[#2E324D] hover:bg-black/5"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {mode !== "all" && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{mode === "week" ? "Week" : "Month"}</div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setStart((s) => shiftPeriod(mode, s, -1))}
                  className="p-2 border border-[#2E324D]/20 bg-white hover:bg-black/5"
                  aria-label={`Previous ${mode}`}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="min-w-[180px] text-center text-sm font-medium text-[#2E324D] px-2">
                  {periodLabel(mode, start)}
                </span>
                <button
                  type="button"
                  onClick={() => setStart((s) => shiftPeriod(mode, s, 1))}
                  disabled={atCurrent}
                  className="p-2 border border-[#2E324D]/20 bg-white hover:bg-black/5 disabled:opacity-40 disabled:hover:bg-white"
                  aria-label={`Next ${mode}`}
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setStart(startOfPeriod(mode, new Date()))}
                  disabled={atCurrent}
                  className="ml-1 text-sm font-semibold text-[#5d7416] hover:underline disabled:text-gray-300 disabled:no-underline"
                >
                  This {mode}
                </button>
              </div>
            </div>
          )}

          <div className="min-w-[220px]">
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Facility</div>
            <Select value={facilityId} onChange={(e) => setFacilityId(e.target.value)} aria-label="Facility">
              <option value="">All facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </div>

          <FilterSelect label="Payment" all="Paid and unpaid" value={status} onChange={(v) => setStatus(v as typeof status)} options={[{ value: "Approved", label: "Awaiting payment" }, { value: "Paid", label: "Paid" }]} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Ref, name, number, service" />
        </div>
      </Panel>

      {error && !data ? (
        <Panel className="p-8 text-center text-sm text-[#EC3338]">{errorMessage(error)}</Panel>
      ) : isLoading || !totals ? (
        <Panel className="p-8 text-center text-sm text-gray-500">Loading approved claims…</Panel>
      ) : (
        <div className={isFetching ? "opacity-70 transition-opacity" : "transition-opacity"}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total approved" value={fmtN(totals.amount)} meta={scope} />
            <StatCard label="Approved claims" value={totals.count} meta={totals.count === 1 ? "claim" : "claims"} />
            <StatCard label="Paid" value={fmtN(totals.paidAmount)} meta="already remitted to facilities" />
            <StatCard label="Awaiting payment" value={fmtN(totals.awaitingPaymentAmount)} meta="approved, not yet paid" />
          </div>

          {!facilityId && totals.byFacility.length > 1 && (
            <Panel className="p-4 mt-4">
              <h3 className="text-base m-0 mb-2">By facility</h3>
              <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                {totals.byFacility.map((f) => (
                  <button
                    key={f.facilityId}
                    type="button"
                    onClick={() => setFacilityId(f.facilityId)}
                    className="text-left group"
                    title={`Show only ${f.facilityName}`}
                  >
                    <div className="flex justify-between gap-3 text-xs mb-0.5">
                      <span className="group-hover:underline">{f.facilityName}</span>
                      <span className="font-semibold whitespace-nowrap">
                        {fmtN(f.amount)} <span className="font-normal text-gray-500">· {f.count}</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-black/5">
                      <div className="h-full bg-[#A8D235]" style={{ width: `${(f.amount / totals.amount) * 100}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </Panel>
          )}

          <Panel className="p-3 mt-4">
            {rows.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500">
                No claims were approved in this window{facilityId ? " for this facility" : ""}.
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Claim</Th>
                    <Th>Enrollee</Th>
                    <Th>Facility</Th>
                    <Th>Services</Th>
                    <Th right>Amount</Th>
                    <Th>Status</Th>
                    <Th>Approved</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const openable = !!claimView(r.id);
                    return (
                      <tr
                        key={r.id}
                        onClick={openable ? () => setSelected(r.id) : undefined}
                        className={openable ? "cursor-pointer hover:bg-black/[0.03]" : undefined}
                      >
                        <Td mono>{r.id}</Td>
                        <Td>
                          <div className="font-medium">{r.name}</div>
                          <div className="text-[11px] text-gray-500 font-mono">{r.kad}</div>
                        </Td>
                        <Td className="text-sm">{r.facilityName}</Td>
                        <Td className="text-sm max-w-[260px]">{r.services}</Td>
                        <Td right className="font-medium whitespace-nowrap">
                          {fmtN(r.amount)}
                        </Td>
                        <Td>
                          <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                          {r.status === "Paid" && (
                            <div
                              className={`flex items-center gap-1 text-[11px] mt-0.5 ${r.paymentProofs ? "text-[#5d7416]" : "text-gray-400"}`}
                            >
                              <Paperclip size={11} />
                              {r.paymentProofs ? `${r.paymentProofs} proof${r.paymentProofs === 1 ? "" : "s"}` : "No proof"}
                            </div>
                          )}
                        </Td>
                        <Td className="text-sm whitespace-nowrap">
                          {fmtDay(r.approvedAt)}
                          <div className="text-[11px] text-gray-500">{r.approvedBy}</div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#2E324D]/20">
                    <td colSpan={4} className="py-2.5 px-2 text-sm font-semibold text-[#2E324D]">
                      Total approved · {totals.count} {totals.count === 1 ? "claim" : "claims"}
                    </td>
                    <td className="py-2.5 px-2 text-right text-base font-bold text-[#2E324D] whitespace-nowrap">
                      {fmtN(totals.amount)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </Table>
            )}
          </Panel>
        </div>
      )}

      <ClaimDetailModal
        claimId={selected}
        onClose={() => setSelected(null)}
        canReview={false}
        canPay={user?.role === "administrator"}
      />
    </div>
  );
}
