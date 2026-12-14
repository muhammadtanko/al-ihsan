import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "./Toast";
import { fmtDay, fmtN } from "../data/utils";
import { Button, DialogActions, DialogTitle, Field, Modal } from "./blueprint";
import { useFormValidation } from "./useFormValidation";
import { Info } from "./dialogs";
import type { ApprovedCode, NewClaimInvestigationRow } from "../types";
import { RequestItems } from "./RequestItems";

// A claim is always raised against an approved code, so the code and the enrollee it
// was issued for arrive filled in, with the approved investigations; the facility confirms what each costs.
export function ClaimFormModal({ code, onClose }: { code: ApprovedCode | null; onClose: () => void }) {
  return (
    <Modal open={!!code} onClose={onClose} width="640px">
      {code && <ClaimForm key={code.id} code={code} onClose={onClose} />}
    </Modal>
  );
}

function ClaimForm({ code, onClose }: { code: ApprovedCode; onClose: () => void }) {
  const { investigations, submitClaim } = useConsoleData();
  const { toast } = useToast();
  // Exactly the investigations approved on the code. A line can be taken off, but none can be added.
  const [rows, setRows] = useState<NewClaimInvestigationRow[]>(() =>
    code.items
      .filter((item) => item.status === "Approved")
      .map((item) => {
        const inv = investigations.find((i) => i.id === item.investigationId);
        return { id: item.id, investigationId: item.investigationId, name: inv?.service ?? item.name, amount: inv ? String(inv.approved) : "" };
      }),
  );
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const v = useFormValidation(() => ({
    investigations: rows.length === 0 ? "A claim needs at least one investigation." : undefined,
    amounts: rows.some((r) => !(Number(r.amount) > 0)) ? "Every line needs an amount above zero." : undefined,
  }));

  const total = rows.reduce((a, r) => a + (Number(r.amount.replace(/[^0-9]/g, "")) || 0), 0);

  const setAmount = (rowId: string, amount: string) =>
    setRows((r) => r.map((x) => (x.id === rowId ? { ...x, amount } : x)));
  const remove = (rowId: string) => setRows((r) => r.filter((x) => x.id !== rowId));

  const submit = async () => {
    if (!v.attempt()) {
      toast("Please complete the highlighted fields.");
      return;
    }
    setSaving(true);
    const id = await submitClaim({ name: code.name, kad: code.kad, linked: code.code, file, investigations: rows });
    setSaving(false);
    if (!id) return; // the reason was shown as a toast; keep the form so nothing is lost
    toast(`${id} submitted — now in the medical officer's review queue.`);
    onClose();
  };

  return (
    <>
      <DialogTitle>Submit a claim</DialogTitle>
      <p className="text-sm text-gray-500 mb-3">
        For authorisation code <span className="font-mono font-semibold text-[#2E324D]">{code.code}</span>. The details
        below come from the approved request, with the approved investigations already added; check the amounts.
      </p>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 bg-[#2E324D]/[0.04] border border-[#2E324D]/10 p-3">
        <Info label="Authorisation code"><span className="font-mono">{code.code}</span></Info>
        <Info label="Approved">{fmtDay(code.approvedAt)}</Info>
        <Info label="Enrollee">{code.name}</Info>
        <Info label="Enrollee number"><span className="font-mono">{code.kad}</span></Info>
        <Info label="Phone">{code.phone || "—"}</Info>
        <Info label="Plan">{code.plan}</Info>
        <Info label="Diagnosis">{code.dx}</Info>
        <Info label="Clinical investigation">
          {code.clinicalInvestigation ? <span className="whitespace-pre-line">{code.clinicalInvestigation}</span> : <span className="text-gray-400">None given</span>}
        </Info>
        <Info label="Referred by">{code.referredBy}</Info>
        {code.claims > 0 && (
          <Info label="Earlier claims">{`${code.claims} already submitted against this code`}</Info>
        )}
      </div>

      <div className="mt-3">
        <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">Decision on the requested investigations</div>
        <RequestItems items={code.items} />
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium text-[#2E324D]">
            Investigations<span className="text-[#EC3338] ml-0.5">*</span>
          </span>
          {rows.length > 0 && (
            <span className="text-[11px] text-gray-500">
              {rows.length} {rows.length === 1 ? "line" : "lines"}
            </span>
          )}
        </div>
        {rows.length === 0 ? (
          <p
            className={`text-xs mt-3 text-center py-4 border border-dashed ${
              v.shown("investigations") ? "text-[#EC3338] border-[#EC3338] bg-red-50" : "text-gray-500 border-black/10"
            }`}
          >
            No investigations left on this claim. Close this window and open the code again to restore them.
          </p>
        ) : (
          <ul className="mt-3 border border-black/10 divide-y divide-black/5">
            {rows.map((row) => {
              const inv = investigations.find((i) => i.id === row.investigationId);
              const amount = Number(row.amount) || 0;
              const edited = !!inv && amount !== inv.approved;
              return (
                <li key={row.id} className="flex items-start gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#2E324D] break-words">{row.name}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">
                      {inv ? (
                        <>
                          {inv.category}
                          {" · "}approved {fmtN(inv.approved)}
                          {edited && <span className="text-[#b45309]"> · price changed</span>}
                        </>
                      ) : (
                        "Not on the price list — enter the amount"
                      )}
                    </div>
                  </div>
                  <label
                    className={`flex items-center border shrink-0 focus-within:ring-1 ${
                      !(Number(row.amount) > 0)
                        ? "border-[#EC3338] bg-red-50 focus-within:border-[#EC3338] focus-within:ring-[#EC3338]"
                        : "border-[#2E324D]/20 bg-white focus-within:border-[#A8D235] focus-within:ring-[#A8D235]"
                    }`}
                  >
                    <span className="pl-2 text-sm text-gray-400" aria-hidden>
                      ₦
                    </span>
                    <input
                      className="w-24 bg-transparent px-2 py-1.5 text-sm text-right text-[#2E324D] outline-none"
                      inputMode="numeric"
                      value={row.amount}
                      onChange={(e) => setAmount(row.id, e.target.value.replace(/[^0-9]/g, ""))}
                      placeholder="0"
                      aria-label={`Amount for ${row.name}`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => remove(row.id)}
                    className="p-1.5 mt-px text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338] shrink-0"
                    aria-label={`Remove ${row.name}`}
                    title="Remove"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {v.shown("amounts") && rows.length > 0 && (
          <p role="alert" className="text-[11px] font-medium text-[#EC3338] mt-1.5">
            {v.errors.amounts}
          </p>
        )}

        <div className="flex justify-between items-center mt-2.5 pt-2.5 border-t border-black/10">
          <span className="text-sm font-semibold text-[#2E324D]">Total</span>
          <span className="text-lg font-bold text-[#2E324D]">{fmtN(total)}</span>
        </div>
      </div>

      <div className="mt-3">
        <Field
          label="Supporting document"
          hint="PDF, PNG, JPG or WebP up to 10 MB — kept private; only reviewers of this claim can download it."
        >
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-gray-600 file:mr-3 file:border file:border-[#2E324D]/20 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[#2E324D] hover:file:bg-black/5"
          />
        </Field>
      </div>

      <DialogActions>
        <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={saving}>
          {saving ? "Submitting…" : "Submit claim"}
        </Button>
      </DialogActions>
      <p className="text-[11px] text-gray-500 mt-2 text-right">
        Enters the pipeline as <strong>Submitted</strong> and joins the medical officer&apos;s review queue.
      </p>
    </>
  );
}
