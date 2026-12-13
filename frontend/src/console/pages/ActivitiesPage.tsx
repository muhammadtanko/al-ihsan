import { useState } from "react";
import { Download, FileText, Image as ImageIcon, Plus, Trash2, X } from "lucide-react";
import { errorMessage, http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useToast } from "../components/Toast";
import { fmtDay, fmtWhen } from "../data/utils";
import {
  ACTIVITY_CATEGORIES,
  useActivities,
  useAddActivityFiles,
  useCreateActivity,
  useDeleteActivity,
  useRemoveActivityFile,
  type Activity,
  type Attachments,
  type NewActivity,
} from "../data/activities";
import { ActivityImage, AttachmentPicker, fileSize } from "../components/ActivityFiles";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import {
  Button,
  DialogActions,
  DialogTitle,
  Field,
  FieldLabel,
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
import { required, useFormValidation } from "../components/useFormValidation";

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};
const blank = (): NewActivity => ({ title: "", date: today(), category: "", location: "", description: "", reports: [], images: [] });

const count = (a: Activity, kind: "report" | "image") => a.files.filter((f) => f.kind === kind).length;

function NewActivityDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateActivity();
  const { toast } = useToast();
  const [form, setForm] = useState<NewActivity>(blank);
  const v = useFormValidation(() => ({
    title: required(form.title, "Give the activity a title."),
    date: required(form.date, "Choose the date of the activity."),
  }));
  const set = (name: "title" | "date" | "category" | "location" | "description") => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const submit = () => {
    if (!v.attempt()) {
      toast("Please complete the highlighted fields.");
      return;
    }
    create.mutate(form, {
      onSuccess: (a) => {
        toast(`${a.id} registered.`);
        setForm(blank());
        v.reset();
        onClose();
      },
      onError: (err) => toast(errorMessage(err)),
    });
  };

  return (
    <Modal open={open} onClose={onClose} width="680px">
      <DialogTitle>Register an activity</DialogTitle>
      <p className="text-[11px] text-gray-500 mb-3 flex items-center gap-1.5">
        <span className="text-[#EC3338]">*</span> marks a required field.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Title" required className="col-span-2" error={v.shown("title")}>
          <Input required invalid={!!v.shown("title")} value={form.title} onChange={set("title")} placeholder="e.g. Community health outreach, Chikun" autoFocus />
        </Field>
        <Field label="Date of activity" required error={v.shown("date")}>
          <Input type="date" required invalid={!!v.shown("date")} value={form.date} onChange={set("date")} />
        </Field>
        <Field label="Type">
          <Select value={form.category} onChange={set("category")}>
            <option value="">Not specified</option>
            {ACTIVITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Location" className="col-span-2">
          <Input value={form.location} onChange={set("location")} placeholder="Where it took place" />
        </Field>
        <Field label="Description" className="col-span-2">
          <Textarea value={form.description} onChange={set("description")} placeholder="What happened, who attended, outcomes…" />
        </Field>
      </div>
      <div className="mt-3">
        <AttachmentPicker
          value={{ reports: form.reports, images: form.images }}
          onChange={(files) => setForm((f) => ({ ...f, ...files }))}
        />
      </div>
      <DialogActions>
        <button onClick={onClose} disabled={create.isPending} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 disabled:opacity-50">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={create.isPending}>
          {create.isPending ? "Uploading…" : "Register activity"}
        </Button>
      </DialogActions>
    </Modal>
  );
}

const NOTHING: Attachments = { reports: [], images: [] };

function ActivityModal({ activity, onClose }: { activity: Activity | null; onClose: () => void }) {
  return (
    <Modal open={!!activity} onClose={onClose} width="760px">
      {activity && <ActivityDetail key={activity.id} activity={activity} onClose={onClose} />}
    </Modal>
  );
}

function ActivityDetail({ activity: a, onClose }: { activity: Activity; onClose: () => void }) {
  const { user } = useConsoleAuth();
  const { toast } = useToast();
  const addFiles = useAddActivityFiles();
  const removeFile = useRemoveActivityFile();
  const remove = useDeleteActivity();
  const [adding, setAdding] = useState<Attachments | null>(null);
  const [confirming, setConfirming] = useState(false);

  const isAdmin = user?.role === "administrator";
  const canEdit = isAdmin || a.createdById === user?.id;
  const reports = a.files.filter((f) => f.kind === "report");
  const images = a.files.filter((f) => f.kind === "image");
  const failed = (err: unknown) => toast(errorMessage(err));

  const drop = (fileId: string, name: string) => {
    if (!window.confirm(`Remove "${name}" from this activity?`)) return;
    removeFile.mutate({ id: a.id, fileId }, { onSuccess: () => toast(`${name} removed.`), onError: failed });
  };
  const upload = () => {
    if (!adding || adding.reports.length + adding.images.length === 0) return toast("Choose at least one file to attach.");
    addFiles.mutate({ id: a.id, ...adding }, { onSuccess: () => (setAdding(null), toast("Files attached.")), onError: failed });
  };

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        <DialogTitle>{a.title}</DialogTitle>
        {a.category && (
          <span className="mt-[-8px]">
            <Tag tone="accent">{a.category}</Tag>
          </span>
        )}
      </div>
      <div className="text-xs text-gray-500">
        <span className="font-mono">{a.id}</span> · {fmtDay(a.date)}
        {a.location && <> · {a.location}</>}
      </div>
      {a.description && <p className="text-sm mt-3 whitespace-pre-line">{a.description}</p>}

      <div className="mt-4">
        <FieldLabel>Report</FieldLabel>
        {reports.length === 0 ? (
          <p className="text-xs text-gray-400 py-1">No report uploaded.</p>
        ) : (
          <ul className="border border-black/10 divide-y divide-black/5">
            {reports.map((f) => (
              <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <FileText size={15} className="text-gray-400 shrink-0" />
                <span className="flex-1 min-w-0 truncate">{f.name}</span>
                <span className="text-[11px] text-gray-500 shrink-0">{fileSize(f.size)}</span>
                <button
                  type="button"
                  onClick={() => void http.download(`/activity/${a.id}/file/${f.id}`, f.name).catch(failed)}
                  className="inline-flex items-center gap-1 text-xs font-semibold border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-2 py-1 hover:bg-[#2E324D]/15"
                >
                  <Download size={12} /> Download
                </button>
                {canEdit && (
                  <button type="button" onClick={() => drop(f.id, f.name)} className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338]" aria-label={`Remove ${f.name}`}>
                    <Trash2 size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4">
        <FieldLabel>Images{images.length ? ` — ${images.length}` : ""}</FieldLabel>
        {images.length === 0 ? (
          <p className="text-xs text-gray-400 py-1">No images attached.</p>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {images.map((f) => (
              <li key={f.id} className="relative aspect-square border border-black/10 overflow-hidden">
                <ActivityImage activityId={a.id} fileId={f.id} name={f.name} />
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => drop(f.id, f.name)}
                    className="absolute top-1 right-1 bg-white/90 p-1 text-[#2E324D] hover:text-[#EC3338]"
                    aria-label={`Remove ${f.name}`}
                  >
                    <X size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {adding && (
        <div className="mt-4 border border-black/10 p-3">
          <AttachmentPicker value={adding} onChange={setAdding} />
          <div className="flex justify-end gap-2 mt-3">
            <button onClick={() => setAdding(null)} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1.5">
              Cancel
            </button>
            <Button variant="primary" onClick={upload} loading={addFiles.isPending}>
              {addFiles.isPending ? "Uploading…" : "Attach files"}
            </Button>
          </div>
        </div>
      )}

      <div className="text-[11px] text-gray-500 mt-3">
        Registered by {a.createdBy} · {fmtWhen(a.createdAt)}
      </div>

      {confirming && (
        <div className="mt-3 border border-[#EC3338] bg-red-50 px-3 py-2 text-sm flex items-center justify-between gap-3 flex-wrap">
          <span>Delete this activity and all its files? This can&apos;t be undone.</span>
          <span className="flex gap-2">
            <button onClick={() => setConfirming(false)} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1.5">
              Keep it
            </button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => remove.mutate(a.id, { onSuccess: () => (toast(`${a.id} deleted.`), onClose()), onError: failed })}
            >
              Delete
            </Button>
          </span>
        </div>
      )}

      <div className="flex justify-end items-center gap-2 mt-4 pt-3 border-t border-black/10">
        <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 mr-auto">
          Close
        </button>
        {isAdmin && !confirming && (
          <Button onClick={() => setConfirming(true)}>
            <Trash2 size={14} /> Delete activity
          </Button>
        )}
        {!adding && (
          <Button variant="primary" onClick={() => setAdding(NOTHING)}>
            <Plus size={15} /> Add files
          </Button>
        )}
      </div>
    </>
  );
}

export default function ActivitiesPage() {
  const { data = [], isLoading, error } = useActivities();
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const period = usePeriod();

  const rows = data.filter(
    (a) => period.includes(a.date) && (!category || a.category === category) && matches(search, [a.title, a.location, a.description, a.id]),
  );
  const shownFilters = [period.mode !== "all" && period.label, category, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ");

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="15"
        title="Activities"
        description="Register an activity — outreach, training, a monitoring visit — upload its report and attach pictures. Click one to open it."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="activities" ids={rows.map((a) => a.id)} filters={shownFilters} />
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus size={15} /> Register activity
            </Button>
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <PeriodFilter period={period} label="Took place in" />
          <FilterSelect label="Type" all="All types" value={category} onChange={setCategory} options={ACTIVITY_CATEGORIES} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Title or location" />
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {error ? error.message : isLoading ? "Loading activities…" : data.length === 0 ? "No activities registered yet." : "No activities match."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Activity</Th>
                <Th>Type</Th>
                <Th>Location</Th>
                <Th>Attachments</Th>
                <Th>Registered by</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => setSelected(a.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(a.id);
                    }
                  }}
                  tabIndex={0}
                  aria-label={`Open activity ${a.title}`}
                  className="cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td className="text-sm whitespace-nowrap">{fmtDay(a.date)}</Td>
                  <Td>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{a.id}</div>
                  </Td>
                  <Td>{a.category ? <Tag tone="accent">{a.category}</Tag> : <span className="text-gray-300">—</span>}</Td>
                  <Td className="text-sm">{a.location ?? "—"}</Td>
                  <Td className="text-xs text-gray-600 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 mr-3" title="Reports">
                      <FileText size={13} /> {count(a, "report")}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Images">
                      <ImageIcon size={13} /> {count(a, "image")}
                    </span>
                  </Td>
                  <Td className="text-xs text-gray-600">{a.createdBy.replace(/ \(.*\)$/, "")}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <NewActivityDialog open={creating} onClose={() => setCreating(false)} />
      <ActivityModal activity={data.find((a) => a.id === selected) ?? null} onClose={() => setSelected(null)} />
    </div>
  );
}
