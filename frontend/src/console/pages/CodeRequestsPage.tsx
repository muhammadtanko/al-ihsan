import { useEffect, useState } from "react";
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
import { minLength, phoneProblem, required, useFormValidation } from "../components/useFormValidation";
import type { NewRequestForm } from "../types";

const EMPTY_FORM: NewRequestForm = { wa: "", name: "", kad: "", phone: "", dx: "", proc: "", planId: "P1", refId: "F3", recvId: "F1" };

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
  // "" = nothing picked yet, OTHER = typed by hand, otherwise an investigation's service name.
  const [procChoice, setProcChoice] = useState("");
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
    proc: required(form.proc, procChoice === OTHER ? "Enter the investigation or procedure." : "Choose an investigation or procedure."),
  }));

  const set = (name: keyof NewRequestForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [name]: e.target.value }));

  const handleSubmit = async () => {
    if (!v.attempt()) {
      toast("Please complete the highlighted fields.");
      return;
    }
    setSaving(true);
    const id = await submitCodeRequest({ ...form, recvId });
    setSaving(false);
    if (!id) return; // the reason was shown as a toast; keep the form so nothing is lost
    setForm(blankForm());
    setProcChoice("");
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
      <DialogTitle>New code request — intake</DialogTitle>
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
        <Field label="Investigation / procedure" required className="col-span-2" error={v.shown("proc")}>
          <Select
            required
            invalid={!!v.shown("proc") && procChoice !== OTHER}
            value={procChoice}
            onChange={(e) => {
              setProcChoice(e.target.value);
              setForm((f) => ({ ...f, proc: e.target.value === OTHER ? "" : e.target.value }));
            }}
          >
            <option value="">Select investigation / procedure</option>
            {[...new Set(investigations.map((i) => i.category))].map((category) => (
              <optgroup key={category} label={category}>
                {investigations
                  .filter((i) => i.category === category)
                  .map((i) => (
                    <option key={i.id} value={i.service}>
                      {i.service}
                    </option>
                  ))}
              </optgroup>
            ))}
            <option value={OTHER}>Other — not on the list…</option>
          </Select>
          {procChoice === OTHER && (
            <Input
              required
              invalid={!!v.shown("proc")}
              className="mt-2"
              value={form.proc}
              onChange={set("proc")}
              placeholder="What the facility is requesting authorisation for"
            />
          )}
        </Field>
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
        <Field label="Receiving facility — appears in the code string">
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
        <button onClick={onClose} disabled={saving} className="text-sm text-gray-500 px-3 py-2 hover:underline disabled:opacity-50">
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
  const { requests, requestView } = useConsoleData();
  const { user } = useConsoleAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const canCreate = user?.role === "administrator" || user?.role === "desk-officer" || user?.role === "facility";
  const canReview = user?.role === "administrator" || user?.role === "medical-officer";

  const counts = {
    pending: requests.filter((r) => r.status === "Pending").length,
    review: requests.filter((r) => r.status === "Under Review").length,
    approved: requests.filter((r) => r.status === "Approved").length,
    rejected: requests.filter((r) => r.status === "Rejected").length,
  };

  const rows = requests.map((r) => requestView(r.id)!);

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="02"
        title="Code Requests — Pre-Authorisation"
        description="Facilities send requests over WhatsApp; a desk officer records them here (manual channel)."
        action={
          canCreate && (
            <Button variant="primary" onClick={() => setNewOpen(true)}>
              + New code request
            </Button>
          )
        }
      />

      <div className="flex gap-2 flex-wrap">
        <Tag tone={statusTone("Pending")}>{counts.pending} pending</Tag>
        <Tag tone={statusTone("Under Review")}>{counts.review} under review</Tag>
        <Tag tone={statusTone("Approved")}>{counts.approved} approved</Tag>
        <Tag tone={statusTone("Rejected")}>{counts.rejected} rejected</Tag>
      </div>

      <Panel className="p-3">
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
