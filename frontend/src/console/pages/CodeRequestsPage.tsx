import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { statusTone } from "../data/utils";
import { useNavigate } from "react-router-dom";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useEnrolleeLookup } from "../data/hooks";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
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
  Textarea,
  Th,
} from "../components/blueprint";
import { RequestDetailModal } from "../components/dialogs";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import { minLength, phoneProblem, required, useFormValidation } from "../components/useFormValidation";
import type { NewRequestForm } from "../types";

const EMPTY_FORM: NewRequestForm = { wa: "", name: "", kad: "", phone: "", dx: "", clinicalInvestigation: "", items: [], planId: "P1", refId: "F3", recvId: "F1" };

const OTHER = "__other__";

function NewRequestDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { plans, facilities, investigations, diagnoses, submitCodeRequest } = useConsoleData();
  const { user } = useConsoleAuth();
  const { toast } = useToast();
  // A facility account always requests as its own facility (the server enforces it too).
  const ownFacilityId = user?.role === "facility" ? user.facilityId : null;
  const ownFacility = facilities.find((f) => f.id === ownFacilityId);
  const blankForm = (): NewRequestForm => ({
    ...EMPTY_FORM,
    refId: ownFacilityId ?? EMPTY_FORM.refId,
    recvId: ownFacilityId ?? EMPTY_FORM.recvId,
  });
  const [form, setForm] = useState<NewRequestForm>(blankForm);
  // The receiving facility may be the requesting facility itself.
  const recvId = form.recvId;
  const [saving, setSaving] = useState(false);
  // An investigation that isn't on the price list is typed here, then added.
  const [typing, setTyping] = useState(false);
  const [custom, setCustom] = useState("");
  const [dxChoice, setDxChoice] = useState("");

  // The enrollee number comes first: if that person is on file here, their details fill in.
  const lookup = useEnrolleeLookup(form.kad);
  const [filled, setFilled] = useState<{ kad: string; name: string; phone: string } | null>(null);
  useEffect(() => {
    if (lookup.state === "found" && lookup.enrollee) {
      const e = lookup.enrollee;
      if (filled?.kad === e.kad) return; // already filled in for this person — don't overwrite their edits
      setForm((f) => ({ ...f, kad: e.kad, name: e.name, phone: e.phone ?? f.phone, planId: e.planId ?? f.planId }));
      setFilled({ kad: e.kad, name: e.name, phone: e.phone ?? "" });
    } else if (lookup.state === "notfound" && filled) {
      // The number no longer matches the person we filled in: clear what we put there (if it's untouched).
      setForm((f) => ({ ...f, name: f.name === filled.name ? "" : f.name, phone: f.phone === filled.phone ? "" : f.phone }));
      setFilled(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup.state, lookup.enrollee?.kad]);

  const v = useFormValidation(() => ({
    kad: required(form.kad, "Enter the enrollee number."),
    name: required(form.name, "Enter the enrollee's name.") ?? minLength(form.name, 2, "The name is too short."),
    phone: phoneProblem(form.phone),
    dx: required(form.dx, dxChoice === OTHER ? "Enter the diagnosis." : "Choose a diagnosis."),
    items: form.items.length === 0 && !custom.trim() ? "Add at least one investigation or procedure." : undefined,
  }));

  const set = (name: keyof NewRequestForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [name]: e.target.value }));

  // Anything still sitting in the "Other" box counts as part of the request.
  const withCustom = () => {
    const name = custom.trim();
    return !name || form.items.some((i) => i.name.toLowerCase() === name.toLowerCase())
      ? form.items
      : [...form.items, { name }];
  };
  const addCustom = () => {
    setForm((f) => ({ ...f, items: withCustom() }));
    setCustom("");
    setTyping(false);
  };
  const chosen = new Set(form.items.map((i) => i.investigationId));

  const handleSubmit = async () => {
    if (!v.attempt()) {
      toast("Please complete the highlighted fields.");
      return;
    }
    setSaving(true);
    const id = await submitCodeRequest({ ...form, items: withCustom(), recvId });
    setSaving(false);
    if (!id) return; // the reason was shown as a toast; keep the form so nothing is lost
    setForm(blankForm());
    setTyping(false);
    setCustom("");
    setDxChoice("");
    setFilled(null);
    v.reset();
    onClose();
    toast(`${id} registered as Pending — now in the medical officer's queue.`);
  };

  const numberHint =
    lookup.state === "found" && lookup.enrollee
      ? `On file: ${lookup.enrollee.name} · ${lookup.enrollee.planName} · ${lookup.enrollee.status}. Their details are filled in below.`
      : lookup.state === "checking"
        ? "Checking the enrollee register…"
        : lookup.state === "notfound"
          ? "Not on file here — enter the details by hand. The request proceeds unverified."
          : "If this person is on file here, their details fill in automatically.";

  return (
    <Modal open={open} onClose={onClose} width="760px">
      <DialogTitle>New pre authorisation code request — intake</DialogTitle>
      {ownFacilityId ? (
        <p className="text-sm text-gray-500 mb-2">
          Request pre-authorisation for an enrollee. It goes to the medical officers&apos; queue; once approved, the code
          appears here and in the claim form of the receiving facility.
        </p>
      ) : (
        <p className="text-sm text-gray-500 mb-2">
          Recorded by the desk officer from the facility&apos;s WhatsApp message. Fields mirror the{" "}
          <code className="font-mono text-xs">code_requests</code> table.
        </p>
      )}
      <p className="text-[11px] text-gray-500 mb-3 flex items-center gap-1.5">
        <span className="text-[#EC3338]">*</span> marks a required field.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Enrollee number" required className="col-span-2" hint={numberHint} error={v.shown("kad")}>
          <Input
            required
            invalid={!!v.shown("kad")}
            value={form.kad}
            onChange={set("kad")}
            placeholder="KAD-000-0000"
            autoFocus
          />
        </Field>
        <Field label="Enrollee name" required error={v.shown("name")}>
          <Input
            required
            invalid={!!v.shown("name")}
            value={form.name}
            onChange={set("name")}
            placeholder="As given by the facility"
          />
        </Field>
        <Field label="Phone" error={v.shown("phone")}>
          <Input
            invalid={!!v.shown("phone")}
            value={form.phone}
            onChange={set("phone")}
            placeholder="0800 000 0000"
          />
        </Field>
        <Field label="Insurance plan">
          <Select value={form.planId} onChange={set("planId")}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.partner}
              </option>
            ))}
          </Select>
        </Field>
        <div className="hidden sm:block" />
        <Field
          label="Diagnosis"
          required
          className="col-span-2"
          error={v.shown("dx")}
          hint={diagnoses.length === 0 ? "The diagnosis list didn't load — reload the page, or choose Other to type one." : undefined}
        >
          <Select
            required
            invalid={!!v.shown("dx") && dxChoice !== OTHER}
            value={dxChoice}
            onChange={(e) => {
              setDxChoice(e.target.value);
              setForm((f) => ({ ...f, dx: e.target.value === OTHER ? "" : e.target.value }));
            }}
          >
            <option value="">Select diagnosis</option>
            {[...new Set(diagnoses.map((d) => d.category))].map((category) => (
              <optgroup key={category} label={category}>
                {diagnoses
                  .filter((d) => d.category === category)
                  .map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
              </optgroup>
            ))}
            <option value={OTHER}>Other — not on the list…</option>
          </Select>
          {dxChoice === OTHER && (
            <Input
              required
              invalid={!!v.shown("dx")}
              className="mt-2"
              value={form.dx}
              onChange={set("dx")}
              placeholder="Clinical justification"
            />
          )}
        </Field>
        <Field
          label="Clinical investigation"
          className="col-span-2"
          hint="Findings, tests or examinations done so far that support this request, e.g. “Temp 39.2°C, malaria test negative”."
        >
          <Textarea
            value={form.clinicalInvestigation}
            onChange={set("clinicalInvestigation")}
            maxLength={2000}
            placeholder="Optional"
          />
        </Field>
        <div className="col-span-2">
          <Field
            label="Investigations / procedures"
            required
            error={v.shown("items")}
            hint="Add every investigation being requested — the medical officer approves or rejects each one."
          >
            <Select
              invalid={!!v.shown("items") && !typing}
              value=""
              onChange={(e) => {
                if (e.target.value === OTHER) return setTyping(true);
                const inv = investigations.find((i) => i.id === e.target.value);
                if (inv) setForm((f) => ({ ...f, items: [...f.items, { investigationId: inv.id, name: inv.service }] }));
              }}
              aria-label="Add an investigation or procedure"
            >
              <option value="">+ Add an investigation / procedure…</option>
              {[...new Set(investigations.map((i) => i.category))].map((category) => (
                <optgroup key={category} label={category}>
                  {investigations
                    .filter((i) => i.category === category)
                    .map((i) => (
                      <option key={i.id} value={i.id} disabled={chosen.has(i.id)}>
                        {i.service}
                        {chosen.has(i.id) ? " (added)" : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
              <option value={OTHER}>Other — not on the list…</option>
            </Select>
          </Field>
          {typing && (
            <div className="flex gap-2 mt-2">
              <Input
                autoFocus
                invalid={!!v.shown("items")}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom();
                  }
                }}
                placeholder="What the facility is requesting authorisation for"
                aria-label="Investigation or procedure not on the list"
              />
              <Button onClick={addCustom} disabled={!custom.trim()}>
                Add
              </Button>
            </div>
          )}
          {form.items.length > 0 && (
            <ul className="mt-2 border border-black/10 divide-y divide-black/5">
              {form.items.map((item, n) => (
                <li key={item.investigationId ?? item.name} className="flex items-center gap-3 px-3 py-2">
                  <span className="text-[11px] text-gray-400 w-4 shrink-0">{n + 1}</span>
                  <span className="flex-1 text-sm text-[#2E324D] break-words">{item.name}</span>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, items: f.items.filter((x) => x !== item) }))}
                    className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338] shrink-0"
                    aria-label={`Remove ${item.name}`}
                    title="Remove"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label="Referring facility" hint={ownFacilityId ? "Your facility — requests are sent in its name." : undefined}>
          {ownFacilityId ? (
            <Input value={ownFacility?.name ?? "—"} readOnly disabled className="bg-gray-50" />
          ) : (
            <Select value={form.refId} onChange={set("refId")}>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Receiving facility">
          <Select value={recvId} onChange={set("recvId")}>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {!ownFacilityId && (
        <Field label="WhatsApp message as received — reference only" className="mt-3">
          <Textarea value={form.wa} onChange={set("wa")} placeholder="Paste the facility's message here…" />
        </Field>
      )}
      <p className="text-[11px] text-gray-500 mt-2">
        TPA: AL-IHSAN · Scheme: KADCHMA — fixed for this deployment. Created by {user?.name}; enters the medical
        officer&apos;s queue as <strong>Pending</strong>.
      </p>
      <DialogActions>
        <button onClick={onClose} disabled={saving} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 disabled:opacity-50">
          Cancel
        </button>
        <Button variant="primary" onClick={handleSubmit} loading={saving}>
          {saving ? "Registering…" : "Register request"}
        </Button>
      </DialogActions>
    </Modal>
  );
}

export default function CodeRequestsPage() {
  const { requests, requestView, facilities, plans } = useConsoleData();
  const { user } = useConsoleAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const canCreate = user?.role === "administrator" || user?.role === "desk-officer" || user?.role === "facility";
  const canReview = user?.role === "administrator" || user?.role === "medical-officer";

  const period = usePeriod();
  const [facilityId, setFacilityId] = useState("");
  const [side, setSide] = useState(""); // "" = either side, otherwise "ref" or "recv"
  const [status, setStatus] = useState("");
  const [planId, setPlanId] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [search, setSearch] = useState("");

  const all = requests.map((r) => requestView(r.id)!);
  // Everything but the status, so the status counts describe the current view.
  const inView = all.filter(
    (r) =>
      period.includes(r.createdIso) &&
      (!facilityId || (side !== "recv" && r.refId === facilityId) || (side !== "ref" && r.recvId === facilityId)) &&
      (!planId || r.planId === planId) &&
      (!reviewer || r.reviewedBy === reviewer) &&
      matches(search, [r.id, r.name, r.kad, r.code, r.proc, r.dx, r.clinicalInvestigation]),
  );
  const rows = inView.filter((r) => !status || r.status === status);
  const of = (s: string) => inView.filter((r) => r.status === s).length;
  const counts = { pending: of("Pending"), review: of("Under Review"), approved: of("Approved"), rejected: of("Rejected") };
  const shownFilters = [
    period.mode !== "all" && period.label,
    facilityId && `${facilities.find((f) => f.id === facilityId)?.name}${side === "ref" ? " (referring)" : side === "recv" ? " (receiving)" : ""}`,
    status,
    planId && plans.find((p) => p.id === planId)?.name,
    reviewer && `decided by ${reviewer}`,
    search.trim() && `search "${search.trim()}"`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="02"
        title="Pre Authorisation Code Requests"
        description="Facilities send requests over WhatsApp; a desk officer records them here (manual channel)."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="requests" ids={rows.map((r) => r.id)} filters={shownFilters} />
            {canCreate && (
              <Button variant="primary" onClick={() => setNewOpen(true)}>
                + New pre authorisation code request
              </Button>
            )}
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3">
          <PeriodFilter period={period} label="Created in" />
          <FilterSelect label="Facility" all="All facilities" value={facilityId} onChange={setFacilityId} options={facilities.map((f) => ({ value: f.id, label: f.name }))} className="w-56" />
          {facilityId && (
            <FilterSelect label="Facility is" all="Either side" value={side} onChange={setSide} options={[{ value: "ref", label: "Referring" }, { value: "recv", label: "Receiving" }]} className="w-36" />
          )}
          <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Pending", "Under Review", "Approved", "Rejected"]} className="w-36" />
          <FilterSelect label="Plan" all="All plans" value={planId} onChange={setPlanId} options={plans.map((p) => ({ value: p.id, label: p.name }))} />
          <FilterSelect label="Decided by" all="Anyone" value={reviewer} onChange={setReviewer} options={distinct(all.map((r) => r.reviewedBy))} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Name, number, code, service" />
        </div>
      </Panel>

      <div className="flex gap-2 flex-wrap items-center">
        <Tag tone={statusTone("Pending")}>{counts.pending} pending</Tag>
        <Tag tone={statusTone("Under Review")}>{counts.review} under review</Tag>
        <Tag tone={statusTone("Approved")}>{counts.approved} approved</Tag>
        <Tag tone={statusTone("Rejected")}>{counts.rejected} rejected</Tag>
        <span className="text-[11px] text-gray-500 ml-auto">
          Showing {rows.length} of {all.length}
        </span>
      </div>

      <Panel className="p-3">
        {rows.length === 0 && <p className="py-8 text-center text-sm text-gray-500">No requests match these filters.</p>}
        <Table>
          <thead>
            <tr>
              <Th>Ref</Th>
              <Th>Enrollee</Th>
              <Th>Diagnosis → Procedure</Th>
              <Th>Referring → Receiving</Th>
              <Th>Status</Th>
              <Th>Code</Th>
              <Th>Created</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} onClick={() => setSelected(r.id)} className="cursor-pointer hover:bg-black/[0.03]">
                <Td mono>{r.id}</Td>
                <Td>
                  <div className="font-medium">{r.name}</div>
                  <div className="text-[11px] text-gray-500 font-mono">
                    {r.kad} {r.verified ? "· verified" : "· unverified"}
                  </div>
                </Td>
                <Td>
                  <div>{r.proc}</div>
                  <div className="text-[11px] text-gray-500">{r.dx}</div>
                </Td>
                <Td className="text-xs">
                  {r.refName} → <strong>{r.recvName}</strong>
                </Td>
                <Td>
                  <Tag tone={r.tone}>{r.status}</Tag>
                  {r.partial && <div className="text-[11px] text-amber-700 mt-0.5 whitespace-nowrap">{r.partial}</div>}
                  {r.reconsidering && (
                    <div className="mt-0.5">
                      <Tag tone="orange">Reconsideration</Tag>
                    </div>
                  )}
                </Td>
                <Td mono>{r.codeShow}</Td>
                <Td className="text-xs text-gray-500">{r.createdAt}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <NewRequestDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <RequestDetailModal
        requestId={selected}
        onClose={() => setSelected(null)}
        canReview={canReview}
        onOpenInQueue={(id) => navigate(`/console/queue?select=${id}`)}
      />
    </div>
  );
}
