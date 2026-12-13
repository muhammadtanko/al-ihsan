import { useState } from "react";
import { statusTone } from "../data/utils";
import { useConsoleData } from "../data/ConsoleDataContext";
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
import type { Facility, FacilityTier, NewFacilityForm } from "../types";
import { ChevronRight } from "lucide-react";
import { FacilityInfoModal } from "../components/InfoModals";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, SearchFilter } from "../components/Filters";

const EMPTY_FORM: NewFacilityForm = { name: "", code: "", tier: "Primary", lga: "", phone: "" };

function AddFacilityDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addFacility } = useConsoleData();
  const { toast } = useToast();
  const [form, setForm] = useState<NewFacilityForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const set = (name: keyof NewFacilityForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [name]: e.target.value }));

  const submit = async () => {
    if (!form.name.trim()) {
      toast("Facility name is required.");
      return;
    }
    setSaving(true);
    const added = await addFacility(form);
    setSaving(false);
    if (!added) return;
    setForm(EMPTY_FORM);
    onClose();
    toast("Facility added to the registry as Pending affiliation.");
  };

  return (
    <Modal open={open} onClose={onClose} width="560px">
      <DialogTitle>Add facility</DialogTitle>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Facility name *" className="col-span-2">
          <Input value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Facility code">
          <Input value={form.code} onChange={set("code")} placeholder="FAC-0000" />
        </Field>
        <Field label="Tier">
          <Select value={form.tier} onChange={set("tier")}>
            <option value="Primary">Primary</option>
            <option value="Secondary">Secondary</option>
            <option value="Tertiary">Tertiary</option>
          </Select>
        </Field>
        <Field label="LGA / location">
          <Input value={form.lga} onChange={set("lga")} />
        </Field>
        <Field label="Contact phone">
          <Input value={form.phone} onChange={set("phone")} />
        </Field>
      </div>
      <p className="text-[11px] text-gray-500 mt-2">
        New facilities start as <strong>Pending</strong> affiliation until accredited.
      </p>
      <DialogActions>
        <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={saving}>
          {saving ? "Adding…" : "Add to registry"}
        </Button>
      </DialogActions>
    </Modal>
  );
}

const TIER_TONE: Record<FacilityTier, "accent" | "accent-2" | "neutral"> = {
  Tertiary: "accent",
  Secondary: "accent-2",
  Primary: "neutral",
};

export default function FacilitiesPage() {
  const { facilities } = useConsoleData();
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<Facility | null>(null);
  const [tier, setTier] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [lga, setLga] = useState("");
  const [search, setSearch] = useState("");
  const rows = facilities.filter(
    (f) =>
      (!tier || f.tier === tier) &&
      (!affiliation || f.status === affiliation) &&
      (!lga || f.lga === lga) &&
      matches(search, [f.name, f.code, f.phone, f.services]),
  );
  const shownFilters = [tier, affiliation, lga, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ");

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="06"
        title="Facilities Registry"
        description="Facilities are records, not users — they interact via WhatsApp with a desk officer mediating. No facility logins in v1."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="facilities" ids={rows.map((f) => f.id)} filters={shownFilters} />
            <Button variant="primary" onClick={() => setOpen(true)}>+ Add facility</Button>
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <FilterSelect label="Tier" all="All tiers" value={tier} onChange={setTier} options={["Primary", "Secondary", "Tertiary"]} className="w-36" />
          <FilterSelect label="Affiliation" all="Any" value={affiliation} onChange={setAffiliation} options={distinct(facilities.map((f) => f.status))} className="w-40" />
          <FilterSelect label="LGA" all="All LGAs" value={lga} onChange={setLga} options={distinct(facilities.map((f) => f.lga))} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Name, code, service" />
          <span className="text-[11px] text-gray-500 ml-auto">
            Showing {rows.length} of {facilities.length}
          </span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Facility</Th>
              <Th>Tier</Th>
              <Th>LGA</Th>
              <Th>Services</Th>
              <Th>Contact</Th>
              <Th right>Codes requested</Th>
              <Th>Affiliation</Th>
              <Th>
                <span className="sr-only">Open</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr
                key={f.id}
                onClick={() => setViewing(f)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setViewing(f);
                    }
                  }}
                  tabIndex={0}
                title="Click to view this facility's details and codes"
                aria-label={`View ${f.name}`}
                className="group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
              >
                <Td mono>{f.code}</Td>
                <Td className="font-medium">{f.name}</Td>
                <Td>
                  <Tag tone={TIER_TONE[f.tier]}>{f.tier}</Tag>
                </Td>
                <Td className="text-sm">{f.lga}</Td>
                <Td className="text-sm text-gray-600">{f.services}</Td>
                <Td className="text-sm">{f.phone}</Td>
                <Td right className="font-medium tabular-nums">
                  {f.codesRequested ?? 0}
                </Td>
                <Td>
                  <Tag tone={statusTone(f.status)}>{f.status}</Tag>
                </Td>
                <Td right>
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#5d7416] opacity-60 group-hover:opacity-100 group-focus:opacity-100">
                    View <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <AddFacilityDialog open={open} onClose={() => setOpen(false)} />
      <FacilityInfoModal facility={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
