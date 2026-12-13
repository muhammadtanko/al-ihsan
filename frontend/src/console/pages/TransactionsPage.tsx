import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { transactionsQuery, useTransactionsReport, type TransactionsFilters } from "../data/hooks";
import { periodLabel, periodRange, shiftPeriod, startOfPeriod, type PeriodMode } from "../data/period";
import { fmtDay, fmtN, statusTone } from "../data/utils";
import { errorMessage, http } from "../../lib/http";
import { useToast } from "../components/Toast";
import {
  Button,
  DialogActions,
  DialogTitle,
  Field,
  Input,
  Modal,
  ModuleHeader,
  Panel,
  Select,
  Table,
  Tag,
  Td,
  Th,
} from "../components/blueprint";
import type { NewTransactionForm } from "../types";
import { SearchFilter, useDebounced } from "../components/Filters";
import { ExportMenu, type ExportFormat } from "../components/ExportMenu";

const EMPTY_FORM: NewTransactionForm = { who: "", amount: "", type: "Premium" };

function RecordTransactionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { recordTransaction } = useConsoleData();
  const { toast } = useToast();
  const [form, setForm] = useState<NewTransactionForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const amt = Number(form.amount.replace(/[^0-9]/g, ""));
    if (!form.who.trim() || !amt) {
      toast("Counterparty and a numeric amount are required.");
      return;
    }
    setSaving(true);
    const recorded = await recordTransaction(form);
    setSaving(false);
    if (!recorded) return;
    setForm(EMPTY_FORM);
    onClose();
    toast("Transaction recorded.");
  };

  return (
    <Modal open={open} onClose={onClose} width="520px">
      <DialogTitle>Record transaction</DialogTitle>
      <p className="text-sm text-gray-500 mb-3">
        Manual admin entry — webhook-confirmed gateway payments arrive on their own.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Enrollee / counterparty *" className="col-span-2">
          <Input value={form.who} onChange={(e) => setForm((f) => ({ ...f, who: e.target.value }))} />
        </Field>
        <Field label="Amount (₦) *">
          <Input value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="0" />
        </Field>
        <Field label="Type">
          <Select
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as NewTransactionForm["type"] }))}
          >
            <option value="Premium">Premium</option>
            <option value="Premium refund">Premium refund</option>
            <option value="Facility payment">Facility payment</option>
          </Select>
        </Field>
      </div>
      <DialogActions>
        <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={saving}>
          {saving ? "Recording…" : "Record"}
        </Button>
      </DialogActions>
    </Modal>
  );
}

type Flow = "all" | "incoming" | "outgoing";

const MODES: { value: PeriodMode; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "all", label: "All time" },
];

const FLOWS: { value: Flow; label: string }[] = [
  { value: "all", label: "All" },
  { value: "incoming", label: "Incoming — self-enrollment" },
  { value: "outgoing", label: "Outgoing — claim payments" },
];

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{label}</div>
      <div className="inline-flex flex-wrap border border-[#2E324D]/20" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
              value === o.value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value, meta, tone }: { label: string; value: string; meta: string; tone?: "in" | "out" }) {
  return (
    <Panel className="p-3">
      <span className="text-[10px] uppercase tracking-wide text-[#5d7416]">{label}</span>
      <div
        className={`text-2xl font-semibold leading-none mt-1 ${
          tone === "in" ? "text-green-700" : tone === "out" ? "text-orange-700" : "text-[#2E324D]"
        }`}
      >
        {value}
      </div>
      <span className="text-[11px] text-gray-500">{meta}</span>
    </Panel>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function TransactionsPage() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<PeriodMode>("all");
  const [start, setStart] = useState(() => startOfPeriod("month", new Date()));
  const [flow, setFlow] = useState<Flow>("all");
  const [status, setStatus] = useState<"" | "Pending" | "Confirmed" | "Failed">("");
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());

  const range = periodRange(mode, start);
  const filters = useMemo<TransactionsFilters>(
    () => ({
      from: range?.from.toISOString(),
      to: range?.to.toISOString(),
      direction: flow === "all" ? undefined : flow,
      status: status || undefined,
      q: q || undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, start.getTime(), flow, status, q],
  );
  const { data, isLoading, error } = useTransactionsReport(filters);
  const rows = data?.rows ?? [];
  const totals = data?.totals;

  const changeMode = (next: PeriodMode) => {
    setMode(next);
    if (next !== "all") setStart(startOfPeriod(next, new Date()));
  };
  const currentStart = mode === "all" ? null : startOfPeriod(mode, new Date());
  const atCurrent = !currentStart || start.getTime() >= currentStart.getTime();

  const exportReport = async (format: ExportFormat) => {
    setExporting(true);
    try {
      await http.download(transactionsQuery(filters, format), `transactions.${format}`);
      toast(`${format.toUpperCase()} exported — check your downloads.`);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="07"
        title="Transactions"
        description="Money in from self-enrollment premiums, and money out to facilities for paid claims. Premiums confirm via gateway webhook, never the browser redirect. Filter by period and direction, then export the report."
        action={
          <div className="flex gap-2">
            <ExportMenu busy={exporting} disabled={!data || rows.length === 0} onExport={(f) => void exportReport(f)} />
            <Button variant="primary" onClick={() => setOpen(true)}>
              + Record transaction
            </Button>
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <Segmented label="Period" options={MODES} value={mode} onChange={changeMode} />

          {mode !== "all" && (
            <div>
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{mode === "week" ? "Week" : "Month"}</div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setStart((s) => shiftPeriod(mode, s, -1))}
                  className="p-2 border border-[#2E324D]/20 bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15"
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
                  className="p-2 border border-[#2E324D]/20 bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 disabled:opacity-40 disabled:hover:bg-[#2E324D]/[0.07]"
                  aria-label={`Next ${mode}`}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          <Segmented label="Direction" options={FLOWS} value={flow} onChange={setFlow} />

          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Status</div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status" className="sm:w-40">
              <option value="">Any status</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
            </Select>
          </div>
          <SearchFilter value={search} onChange={setSearch} placeholder="Reference, name or claim" />
        </div>
      </Panel>

      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Money in"
            tone="in"
            value={fmtN(totals.incoming.amount)}
            meta={`${plural(totals.incoming.count, "premium")} confirmed`}
          />
          <StatCard
            label="Money out"
            tone="out"
            value={fmtN(totals.outgoing.amount)}
            meta={`${plural(totals.outgoing.count, "payment")} confirmed`}
          />
          <StatCard
            label="Net"
            value={`${totals.net < 0 ? "−" : ""}${fmtN(Math.abs(totals.net))}`}
            meta="Confirmed in minus confirmed out"
          />
          <StatCard
            label="Not yet confirmed"
            value={String(totals.pending.count + totals.failed.count)}
            meta={`${totals.pending.count} pending · ${totals.failed.count} failed`}
          />
        </div>
      )}

      <Panel className="p-3">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {error ? error.message : isLoading ? "Loading transactions…" : "No transactions match these filters."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Date</Th>
                <Th>Direction</Th>
                <Th>Enrollee / counterparty</Th>
                <Th right>Amount</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const incoming = t.direction === "Incoming";
                const counted = t.status === "Confirmed";
                return (
                  <tr key={t.ref}>
                    <Td mono>{t.ref}</Td>
                    <Td className="text-sm text-gray-600 whitespace-nowrap">{fmtDay(t.date)}</Td>
                    <Td>
                      <Tag tone={incoming ? "success" : "orange"}>
                        <span className="inline-flex items-center gap-1">
                          {incoming ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                          {t.direction}
                        </span>
                      </Tag>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        {t.source}
                        {t.type === "Premium refund" ? "" : ` · ${t.type}`}
                      </div>
                    </Td>
                    <Td className="font-medium">
                      {t.who}
                      {t.claimId && <div className="text-[11px] text-gray-500 font-mono font-normal">Claim {t.claimId}</div>}
                    </Td>
                    <Td
                      right
                      className={`font-medium whitespace-nowrap tabular-nums ${
                        !counted ? "text-gray-400" : incoming ? "text-green-700" : "text-orange-700"
                      }`}
                    >
                      {incoming ? "+" : "−"}
                      {fmtN(t.amount)}
                    </Td>
                    <Td>
                      <Tag tone={statusTone(t.status)}>{t.status}</Tag>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {rows.length > 0 && (
          <p className="text-[11px] text-gray-500 mt-2">
            {rows.length} {rows.length === 1 ? "entry" : "entries"} · totals above count confirmed entries only; greyed amounts are pending or failed.
          </p>
        )}
      </Panel>

      <RecordTransactionDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
