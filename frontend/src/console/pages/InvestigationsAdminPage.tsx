import { useState } from "react";
import { Pencil } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { PRICING_META } from "../data/investigations";
import { fmtN, type Tone } from "../data/utils";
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
import type { Investigation } from "../types";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, SearchFilter } from "../components/Filters";

const TONES: Tone[] = ["accent", "accent-2", "neutral", "outline"];
const categoryTone = (categories: string[], category: string): Tone =>
  TONES[Math.max(0, categories.indexOf(category)) % TONES.length];

// Categories in the order the tariff lists them.
const categoriesOf = (investigations: Investigation[]) => [...new Set(investigations.map((i) => i.category))];

function EditInvestigationForm({ investigation, onClose }: { investigation: Investigation; onClose: () => void }) {
  const { updateInvestigation, investigations } = useConsoleData();
  const categories = categoriesOf(investigations);
  const { toast } = useToast();
  const [draft, setDraft] = useState({
    service: investigation.service,
    category: investigation.category,
    baseline: String(investigation.baseline ?? 0),
    approved: String(investigation.approved),
  });

  const save = async () => {
    const baseline = Number(draft.baseline.replace(/[^0-9]/g, ""));
    const approved = Number(draft.approved.replace(/[^0-9]/g, ""));
    if (!draft.service.trim() || !approved) {
      toast("Service name and an approved price greater than zero are required.");
      return;
    }
    const saved = await updateInvestigation(investigation.id, {
      service: draft.service.trim(),
      category: draft.category,
      baseline,
      approved,
    });
    if (!saved) return;
    toast(`${draft.service.trim()} updated.`);
    onClose();
  };

  return (
    <>
      <DialogTitle>Edit investigation</DialogTitle>
      <p className="text-sm text-gray-500 mb-3 font-mono">{investigation.id}</p>
      <div className="flex flex-col gap-3">
        <Field label="Service *">
          <Input value={draft.service} onChange={(e) => setDraft((d) => ({ ...d, service: e.target.value }))} />
        </Field>
        <Field label="Category">
          <Select value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Baseline (₦)" hint="Pre-review reference price">
            <Input
              inputMode="numeric"
              value={draft.baseline}
              onChange={(e) => setDraft((d) => ({ ...d, baseline: e.target.value.replace(/[^0-9]/g, "") }))}
            />
          </Field>
          <Field label="KADCHMA Approved (₦) *" hint="Used on claims">
            <Input
              inputMode="numeric"
              value={draft.approved}
              onChange={(e) => setDraft((d) => ({ ...d, approved: e.target.value.replace(/[^0-9]/g, "") }))}
            />
          </Field>
        </div>
      </div>
      <DialogActions>
        <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={save}>
          Save changes
        </Button>
      </DialogActions>
    </>
  );
}

function EditInvestigationModal({
  investigation,
  onClose,
}: {
  investigation: Investigation | null;
  onClose: () => void;
}) {
  return (
    <Modal open={!!investigation} onClose={onClose} width="480px">
      {investigation && <EditInvestigationForm key={investigation.id} investigation={investigation} onClose={onClose} />}
    </Modal>
  );
}

export default function InvestigationsAdminPage() {
  const { investigations, loading } = useConsoleData();
  const [editing, setEditing] = useState<Investigation | null>(null);
  const categories = categoriesOf(investigations);
  const [onlyCategory, setOnlyCategory] = useState("");
  const [search, setSearch] = useState("");
  const shown = investigations.filter((i) => (!onlyCategory || i.category === onlyCategory) && matches(search, [i.id, i.service, i.category]));
  const shownFilters = [onlyCategory, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ");

  return (
    <div className="space-y-4">
      <ModuleHeader
        n="11"
        title="Investigation Prices"
        description={`${PRICING_META.title}. Facilities pick from this list when submitting a claim, and medical officers can still adjust individual claim amounts during review.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone="outline">Effective {PRICING_META.effectiveDate}</Tag>
            <ExportButton dataset="investigations" ids={shown.map((i) => i.id)} filters={shownFilters} label="Export price list" />
          </div>
        }
      />

      {loading && investigations.length === 0 && (
        <Panel className="p-10 text-center text-sm text-gray-500">Loading the price list…</Panel>
      )}

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3">
          <FilterSelect label="Category" all="All categories" value={onlyCategory} onChange={setOnlyCategory} options={categories} className="w-64" />
          <SearchFilter value={search} onChange={setSearch} placeholder="Service or ID" />
          <span className="text-[11px] text-gray-500 ml-auto">
            Showing {shown.length} of {investigations.length}
          </span>
        </div>
      </Panel>
      {!loading && investigations.length > 0 && shown.length === 0 && (
        <Panel className="p-10 text-center text-sm text-gray-500">No services match these filters.</Panel>
      )}

      {categories.map((category) => {
        const rows = shown.filter((i) => i.category === category);
        if (rows.length === 0) return null;
        return (
          <div key={category}>
            <h2 className="text-lg mb-2 text-[#2E324D] flex items-center gap-2">
              {category} <Tag tone={categoryTone(categories, category)}>{rows.length}</Tag>
            </h2>
            <Panel className="p-3">
              <Table>
                <thead>
                  <tr>
                    <Th>ID</Th>
                    <Th>Service</Th>
                    <Th right>Baseline (₦)</Th>
                    <Th right>KADCHMA Approved (₦)</Th>
                    <Th>
                      <span className="sr-only">Actions</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((inv) => (
                    <tr key={inv.id}>
                      <Td mono>{inv.id}</Td>
                      <Td className="font-medium">{inv.service}</Td>
                      <Td right className="text-gray-500">
                        {fmtN(inv.baseline ?? 0)}
                      </Td>
                      <Td right className="font-semibold">
                        {fmtN(inv.approved)}
                      </Td>
                      <Td right>
                        <button
                          type="button"
                          onClick={() => setEditing(inv)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Panel>
          </div>
        );
      })}

      <EditInvestigationModal investigation={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
