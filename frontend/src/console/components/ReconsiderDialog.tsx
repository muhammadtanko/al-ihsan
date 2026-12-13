import { useState } from "react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "./Toast";
import { Button, DialogActions, DialogTitle, Field, Modal, Textarea } from "./blueprint";
import { ItemHistory } from "./RequestItems";
import { minLength, required, useFormValidation } from "./useFormValidation";
import type { RequestItem } from "../types";

// A facility sends rejected investigations back with additional clinical notes, so the
// same request (and its code) is reconsidered and no new one has to be made.
export function ReconsiderDialog({ requestId, items, onClose }: { requestId: string; items: RequestItem[]; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} width="640px">
      <ReconsiderForm requestId={requestId} items={items} onClose={onClose} />
    </Modal>
  );
}

function ReconsiderForm({ requestId, items, onClose }: { requestId: string; items: RequestItem[]; onClose: () => void }) {
  const { requestReconsideration } = useConsoleData();
  const { toast } = useToast();
  const eligible = items.filter((i) => i.status === "Rejected" && !i.final);
  const [picked, setPicked] = useState(() => new Set(eligible.map((i) => i.id)));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const v = useFormValidation(() => ({
    items: picked.size === 0 ? "Choose at least one investigation." : undefined,
    notes: required(notes, "Add the clinical notes that support the request.") ?? minLength(notes.trim(), 10, "Add a little more: what has been found since."),
  }));
  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const submit = async () => {
    if (!v.attempt()) return toast("Please complete the highlighted fields.");
    setSaving(true);
    const done = await requestReconsideration(requestId, [...picked], notes.trim());
    setSaving(false);
    if (!done) return; // the reason was shown as a toast
    toast(`Sent back for reconsideration — ${picked.size} ${picked.size === 1 ? "investigation" : "investigations"}. A medical officer will look at it again.`);
    onClose();
  };

  return (
    <>
      <DialogTitle>Ask for reconsideration</DialogTitle>
      <p className="text-sm text-gray-500 mb-3">
        Add what has been found or done since, and a medical officer will look again at the same request. If it is approved it gets the same code
        {" "}
        — you don&apos;t need to make a new request.
      </p>

      <div className="text-[13px] font-medium text-[#2E324D] mb-1">Investigations to reconsider</div>
      <ul className={`border ${v.shown("items") ? "border-[#EC3338]" : "border-black/10"} divide-y divide-black/5`}>
        {eligible.map((item) => (
          <li key={item.id} className="px-3 py-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" className="mt-1 accent-[#2E324D]" checked={picked.has(item.id)} onChange={() => toggle(item.id)} />
              <span className="min-w-0 flex-1">
                <span className="text-sm font-medium text-[#2E324D]">{item.name}</span>
                {item.reason && <span className="block text-[11px] text-red-700">Rejected: {item.reason}</span>}
              </span>
            </label>
            <div className="pl-6">
              <ItemHistory item={item} />
            </div>
          </li>
        ))}
      </ul>
      {v.shown("items") && (
        <p role="alert" className="text-[11px] font-medium text-[#EC3338] mt-1">
          {v.errors.items}
        </p>
      )}

      <div className="mt-3">
        <Field label="Additional clinical notes" required error={v.shown("notes")} hint="Findings, test results or examination notes that support these investigations.">
          <Textarea
            required
            invalid={!!v.shown("notes")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
            placeholder="e.g. Fever persists after 5 days of treatment; malaria test negative; patient now has abdominal tenderness."
          />
        </Field>
      </div>

      <DialogActions>
        <button onClick={onClose} disabled={saving} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={saving}>
          {saving ? "Sending…" : "Send for reconsideration"}
        </Button>
      </DialogActions>
    </>
  );
}
