import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { errorMessage } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useToast } from "../components/Toast";
import { fmtDay, fmtN, fmtWhen } from "../data/utils";
import { useConsoleData } from "../data/ConsoleDataContext";
import { usePaymentHistory, usePaymentsDue, useRecordPayment, type DueFacility, type PaymentRecord } from "../data/payments";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import { ProofPicker } from "../components/ProofPicker";
import { Button, DialogActions, DialogTitle, Field, Input, Modal, ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";

function Tile({ label, value, meta }: { label: string; value: string; meta: string }) {
  return (
    <Panel className="p-3">
      <span className="text-[10px] uppercase tracking-wide text-[#5d7416]">{label}</span>
      <div className="text-2xl font-semibold text-[#2E324D] leading-none mt-1">{value}</div>
      <span className="text-[11px] text-gray-500">{meta}</span>
    </Panel>
  );
}

// Pay one facility: every claim currently owed to it, ticked. Untick any that shouldn't be paid yet.
function PayModal({ facility, canPay, onClose }: { facility: DueFacility | null; canPay: boolean; onClose: () => void }) {
  return (
    <Modal open={!!facility} onClose={onClose} width="820px">
      {facility && <PayForm key={facility.facilityId} facility={facility} canPay={canPay} onClose={onClose} />}
    </Modal>
  );
}

function PayForm({ facility, canPay, onClose }: { facility: DueFacility; canPay: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const record = useRecordPayment();
  const [picked, setPicked] = useState(() => new Set(facility.claims.map((c) => c.id)));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [proofs, setProofs] = useState<File[]>([]);

  const chosen = facility.claims.filter((c) => picked.has(c.id));
  const total = chosen.reduce((a, c) => a + c.amount, 0);
  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const submit = () =>
    record.mutate(
      { facilityId: facility.facilityId, claimIds: chosen.map((c) => c.id), expectedTotal: total, reference, note, proofs },
      {
        onSuccess: (p) => {
          toast(`${p.id} recorded: ${fmtN(p.amount)} to ${facility.facilityName} for ${p.claimCount} ${p.claimCount === 1 ? "claim" : "claims"}.`);
          onClose();
        },
        onError: (err) => toast(errorMessage(err)),
      },
    );

  return (
    <>
      <DialogTitle>{facility.facilityName}</DialogTitle>
      <p className="text-sm text-gray-500 mb-3">
        <span className="font-mono">{facility.facilityCode}</span> · {facility.claimCount} approved {facility.claimCount === 1 ? "claim" : "claims"} not yet paid
      </p>

      <div className="border border-black/10 max-h-[300px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white">
            <tr>
              {canPay && <th className="w-8" />}
              <th className="text-left py-2 px-2 text-[11px] uppercase tracking-wide text-gray-500">Claim</th>
              <th className="text-left py-2 px-2 text-[11px] uppercase tracking-wide text-gray-500">Enrollee</th>
              <th className="text-left py-2 px-2 text-[11px] uppercase tracking-wide text-gray-500">Services</th>
              <th className="text-left py-2 px-2 text-[11px] uppercase tracking-wide text-gray-500">Approved</th>
              <th className="text-right py-2 px-2 text-[11px] uppercase tracking-wide text-gray-500">Amount</th>
            </tr>
          </thead>
          <tbody>
            {facility.claims.map((c) => (
              <tr key={c.id} className={`border-t border-black/5 ${canPay && !picked.has(c.id) ? "opacity-50" : ""}`}>
                {canPay && (
                  <td className="px-2">
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={`Include ${c.id}`} className="accent-[#2E324D]" />
                  </td>
                )}
                <td className="py-2 px-2 font-mono text-xs">{c.id}</td>
                <td className="py-2 px-2">
                  <div className="font-medium">{c.name}</div>
                  <div className="text-[11px] text-gray-500 font-mono">{c.kad}</div>
                </td>
                <td className="py-2 px-2 max-w-[220px]">
                  <div className="truncate">{c.services}</div>
                </td>
                <td className="py-2 px-2 text-xs text-gray-600 whitespace-nowrap">{fmtDay(c.approvedAt)}</td>
                <td className="py-2 px-2 text-right font-medium whitespace-nowrap">{fmtN(c.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center mt-2 pt-2 border-t border-black/10">
        <span className="text-sm font-semibold text-[#2E324D]">
          Total to pay <span className="font-normal text-gray-500">· {chosen.length} of {facility.claimCount} claims</span>
        </span>
        <span className="text-xl font-bold text-[#2E324D]">{fmtN(total)}</span>
      </div>

      {canPay ? (
        <div className="grid grid-cols-2 gap-3 mt-3">
          <Field label="Transfer reference" hint="The bank reference or receipt number">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" maxLength={120} />
          </Field>
          <Field label="Note">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. week 49" maxLength={500} />
          </Field>
          <div className="col-span-2">
            <div className="text-[13px] font-medium text-[#2E324D] mb-1">Proof of payment</div>
            <ProofPicker files={proofs} onChange={setProofs} />
            <p className="text-[11px] text-gray-500 mt-1">The same proof is attached to each claim paid.</p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-500 mt-3">Only finance officers and administrators can record a payment.</p>
      )}

      <DialogActions>
        <button onClick={onClose} disabled={record.isPending} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Close
        </button>
        {canPay && (
          <Button variant="teal" onClick={submit} loading={record.isPending} disabled={chosen.length === 0}>
            {record.isPending ? "Recording…" : `Record payment of ${fmtN(total)}`}
          </Button>
        )}
      </DialogActions>
    </>
  );
}

function DueTab({ canPay }: { canPay: boolean }) {
  const { data, isLoading, error } = usePaymentsDue();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const rows = (data?.facilities ?? []).filter((f) => matches(search, [f.facilityName, f.facilityCode]));
  const totals = data?.totals;

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Tile label="Total owed now" value={fmtN(totals?.amount ?? 0)} meta="approved claims not yet paid" />
        <Tile label="Facilities to pay" value={String(totals?.facilities ?? 0)} meta="with something owed" />
        <Tile label="Claims waiting" value={String(totals?.claims ?? 0)} meta="approved, unpaid" />
      </div>

      <Panel className="p-3">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <SearchFilter value={search} onChange={setSearch} placeholder="Facility name or code" />
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="payments-due" ids={rows.map((f) => f.facilityId)} filters={search.trim() ? `search "${search.trim()}"` : "payments due"} label="Export summary" />
            <ExportButton dataset="payment-claims" ids={rows.flatMap((f) => f.claims.map((c) => c.id))} filters={search.trim() ? `search "${search.trim()}"` : "payments due"} label="Export claim detail" />
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {error ? error.message : isLoading ? "Working it out…" : (data?.facilities.length ?? 0) === 0 ? "Nothing is owed right now. Every approved claim has been paid." : "No facility matches."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Facility</Th>
                <Th right>Claims</Th>
                <Th right>Amount due</Th>
                <Th>Oldest approval</Th>
                <Th>
                  <span className="sr-only">Pay</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr
                  key={f.facilityId}
                  onClick={() => setOpen(f.facilityId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpen(f.facilityId);
                    }
                  }}
                  tabIndex={0}
                  title="Click to see the claims and record the payment"
                  className="group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td>
                    <div className="font-medium">{f.facilityName}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{f.facilityCode}</div>
                  </Td>
                  <Td right>{f.claimCount}</Td>
                  <Td right className="font-bold text-[#2E324D] whitespace-nowrap">
                    {fmtN(f.amount)}
                  </Td>
                  <Td className="text-sm text-gray-600 whitespace-nowrap">{fmtDay(f.oldestApprovedAt)}</Td>
                  <Td right>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#5d7416] opacity-70 group-hover:opacity-100 whitespace-nowrap">
                      {canPay ? "Pay" : "View"} <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#2E324D]/20 font-bold text-[#2E324D]">
                <td className="py-2.5 px-2">Total{search.trim() ? " (shown)" : ""}</td>
                <td className="py-2.5 px-2 text-right">{rows.reduce((a, f) => a + f.claimCount, 0)}</td>
                <td className="py-2.5 px-2 text-right whitespace-nowrap">{fmtN(rows.reduce((a, f) => a + f.amount, 0))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </Table>
        )}
      </Panel>

      <PayModal facility={data?.facilities.find((f) => f.facilityId === open) ?? null} canPay={canPay} onClose={() => setOpen(null)} />
    </>
  );
}

function HistoryTab() {
  const { facilities } = useConsoleData();
  const period = usePeriod();
  const [facilityId, setFacilityId] = useState("");
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = usePaymentHistory({ from: period.from, to: period.to, facilityId: facilityId || undefined });
  const rows = (data?.rows ?? []).filter((p: PaymentRecord) => matches(search, [p.id, p.reference, p.note, p.paidBy, p.claimIds.join(" ")]));
  const shownFilters = [period.mode !== "all" && period.label, facilityId && facilities.find((f) => f.id === facilityId)?.name, search.trim() && `search "${search.trim()}"`]
    .filter(Boolean)
    .join(", ");

  return (
    <Panel className="p-3">
      <div className="flex flex-wrap items-end gap-3 mb-3">
        <PeriodFilter period={period} label="Paid in" />
        <FilterSelect label="Facility" all="All facilities" value={facilityId} onChange={setFacilityId} options={facilities.map((f) => ({ value: f.id, label: f.name }))} className="w-56" />
        <SearchFilter value={search} onChange={setSearch} placeholder="Payment, reference, claim" />
        <span className="ml-auto">
          <ExportButton dataset="payments-made" ids={rows.map((p) => p.id)} filters={shownFilters} />
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="py-10 text-center text-sm text-gray-500">{error ? error.message : isLoading ? "Loading…" : "No payments match."}</div>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Payment</Th>
              <Th>Paid on</Th>
              <Th>Facility</Th>
              <Th right>Claims</Th>
              <Th right>Amount</Th>
              <Th>Reference</Th>
              <Th>Paid by</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-black/5 align-top">
                <Td mono>{p.id}</Td>
                <Td className="text-sm whitespace-nowrap">{fmtWhen(p.paidAt)}</Td>
                <Td className="font-medium">{p.facilityName}</Td>
                <Td right>
                  {p.claimCount}
                  <div className="text-[10px] text-gray-400 font-mono max-w-[140px] truncate" title={p.claimIds.join(", ")}>
                    {p.claimIds.join(" ")}
                  </div>
                </Td>
                <Td right className="font-semibold whitespace-nowrap">
                  {fmtN(p.amount)}
                </Td>
                <Td className="text-sm">
                  {p.reference ?? <span className="text-gray-300">—</span>}
                  {p.note && <div className="text-[11px] text-gray-500">{p.note}</div>}
                </Td>
                <Td className="text-sm text-gray-600">{p.paidBy}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-[#2E324D]/20 font-bold text-[#2E324D]">
              <td className="py-2.5 px-2" colSpan={3}>
                {rows.length} {rows.length === 1 ? "payment" : "payments"}
              </td>
              <td className="py-2.5 px-2 text-right">{rows.reduce((a, p) => a + p.claimCount, 0)}</td>
              <td className="py-2.5 px-2 text-right whitespace-nowrap">{fmtN(rows.reduce((a, p) => a + p.amount, 0))}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </Table>
      )}
    </Panel>
  );
}

export default function PaymentsPage() {
  const { user } = useConsoleAuth();
  const [tab, setTab] = useState<"due" | "history">("due");
  const canPay = user?.role === "administrator" || user?.role === "finance-officer";

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="18"
        title="Payments"
        description="What each facility is owed right now: its approved claims that haven't been paid, added up. Click a facility to see the claims and pay them all in one go."
      />
      <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label="View">
        {(
          [
            ["due", "Due now"],
            ["history", "Payments made"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
              tab === value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "due" ? <DueTab canPay={canPay} /> : <HistoryTab />}
    </div>
  );
}
