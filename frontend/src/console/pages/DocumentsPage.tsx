import { useState } from "react";
import { Download, FileText, Pencil, Plus, Trash2, Users } from "lucide-react";
import { errorMessage, http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useToast } from "../components/Toast";
import { fileSize } from "../components/ActivityFiles";
import { AudiencePicker, FilesPicker } from "../components/DocumentParts";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import { required, useFormValidation } from "../components/useFormValidation";
import { fmtDay, fmtWhen } from "../data/utils";
import {
  DOCUMENT_CATEGORIES,
  useDeleteDocument,
  useDocuments,
  usePeople,
  useUpdateDocument,
  useUploadDocument,
  type Audience,
  type DocumentCategory,
  type StaffDocument,
} from "../data/documents";
import { ROLE_LABEL } from "../access/usersStore";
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
import type { ConsoleRole } from "../types";

interface Draft {
  title: string;
  description: string;
  category: DocumentCategory;
  audience: Audience;
  recipientIds: string[];
}
const blank = (): Draft => ({ title: "", description: "", category: "Other", audience: "everyone", recipientIds: [] });

const sharedLabel = (d: StaffDocument) =>
  d.audience === "everyone" ? "All staff" : d.recipients.length ? `${d.recipients.length} ${d.recipients.length === 1 ? "person" : "people"}` : "Selected people";

// Upload a new document, or change the details and audience of an existing one.
function DocumentDialog({ editing, open, onClose }: { editing: StaffDocument | null; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} width="680px">
      {open && <DocumentForm key={editing?.id ?? "new"} editing={editing} onClose={onClose} />}
    </Modal>
  );
}

function DocumentForm({ editing, onClose }: { editing: StaffDocument | null; onClose: () => void }) {
  const { toast } = useToast();
  const upload = useUploadDocument();
  const update = useUpdateDocument();
  const people = usePeople(true);
  const [draft, setDraft] = useState<Draft>(
    editing
      ? { title: editing.title, description: editing.description ?? "", category: editing.category, audience: editing.audience, recipientIds: editing.recipients.map((r) => r.id) }
      : blank(),
  );
  const [files, setFiles] = useState<File[]>([]);
  const busy = upload.isPending || update.isPending;

  const v = useFormValidation(() => ({
    title: required(draft.title, "Give the document a title."),
    files: !editing && files.length === 0 ? "Choose at least one file." : undefined,
    people: draft.audience === "selected" && draft.recipientIds.length === 0 ? "Choose at least one person, or share it with all staff." : undefined,
  }));

  const done = (message: string) => ({
    onSuccess: () => {
      toast(message);
      onClose();
    },
    onError: (err: unknown) => toast(errorMessage(err)),
  });

  const submit = () => {
    if (!v.attempt()) {
      toast("Please complete the highlighted fields.");
      return;
    }
    if (editing) update.mutate({ id: editing.id, ...draft }, done("Document updated."));
    else upload.mutate({ ...draft, files }, done("Document uploaded."));
  };

  return (
    <>
      <DialogTitle>{editing ? "Change document" : "Upload a document"}</DialogTitle>
      <p className="text-[11px] text-gray-500 mb-3 flex items-center gap-1.5">
        <span className="text-[#EC3338]">*</span> marks a required field.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Title" required className="col-span-2" error={v.shown("title")}>
          <Input required invalid={!!v.shown("title")} value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder="e.g. Staff handbook 2027" autoFocus />
        </Field>
        <Field label="Category">
          <Select value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value as DocumentCategory }))}>
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <div />
        <Field label="Description" className="col-span-2">
          <Textarea value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} maxLength={1000} placeholder="Optional — what it is and who it is for" />
        </Field>
      </div>

      {!editing && (
        <div className="mt-3">
          <div className="text-[13px] font-medium text-[#2E324D] mb-1">
            Files<span className="text-[#EC3338] ml-0.5">*</span>
          </div>
          <FilesPicker files={files} onChange={setFiles} />
          {v.shown("files") && (
            <p role="alert" className="text-[11px] font-medium text-[#EC3338] mt-1">
              {v.errors.files}
            </p>
          )}
        </div>
      )}

      <div className="mt-3">
        <AudiencePicker
          audience={draft.audience}
          recipientIds={draft.recipientIds}
          people={people.data ?? []}
          loading={people.isLoading}
          onChange={(next) => setDraft((d) => ({ ...d, ...next }))}
          error={v.shown("people")}
        />
      </div>

      <DialogActions>
        <button onClick={onClose} disabled={busy} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 disabled:opacity-50">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={busy}>
          {busy ? (editing ? "Saving…" : "Uploading…") : editing ? "Save changes" : "Upload document"}
        </Button>
      </DialogActions>
    </>
  );
}

function DocumentModal({ doc, onClose, onEdit }: { doc: StaffDocument | null; onClose: () => void; onEdit: (d: StaffDocument) => void }) {
  return (
    <Modal open={!!doc} onClose={onClose} width="680px">
      {doc && <DocumentDetail key={doc.id} doc={doc} onClose={onClose} onEdit={() => onEdit(doc)} />}
    </Modal>
  );
}

function DocumentDetail({ doc, onClose, onEdit }: { doc: StaffDocument; onClose: () => void; onEdit: () => void }) {
  const { toast } = useToast();
  const remove = useDeleteDocument();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        <DialogTitle>{doc.title}</DialogTitle>
        <span className="mt-[-8px]">
          <Tag tone="accent">{doc.category}</Tag>
        </span>
      </div>
      <div className="text-xs text-gray-500">
        <span className="font-mono">{doc.id}</span> · uploaded by {doc.uploadedBy} · {fmtWhen(doc.createdAt)}
      </div>
      {doc.description && <p className="text-sm mt-3 whitespace-pre-line">{doc.description}</p>}

      <div className="mt-4">
        <FieldLabel>Files</FieldLabel>
        <ul className="border border-black/10 divide-y divide-black/5">
          {doc.files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <FileText size={15} className="text-gray-400 shrink-0" />
              <span className="flex-1 min-w-0 truncate">{f.name}</span>
              <span className="text-[11px] text-gray-500 shrink-0">{fileSize(f.size)}</span>
              <button
                type="button"
                onClick={() => void http.download(`/document/${doc.id}/file/${f.id}`, f.name).catch((err) => toast(errorMessage(err)))}
                className="inline-flex items-center gap-1 text-xs font-semibold border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-2 py-1 hover:bg-[#2E324D]/15"
              >
                <Download size={12} /> Download
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        <FieldLabel>Shared with</FieldLabel>
        {doc.audience === "everyone" ? (
          <p className="text-sm">All staff</p>
        ) : doc.canManage ? (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {doc.recipients.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 bg-[#2E324D]/10 text-[#2E324D] text-xs px-2 py-0.5" title={ROLE_LABEL[r.role as ConsoleRole] ?? r.role}>
                <Users size={11} /> {r.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm">
            Shared with you{(doc.sharedWithCount ?? 1) > 1 ? ` and ${doc.sharedWithCount! - 1} other ${doc.sharedWithCount! - 1 === 1 ? "person" : "people"}` : " only"}
          </p>
        )}
      </div>

      {confirming && (
        <div className="mt-3 border border-[#EC3338] bg-red-50 px-3 py-2 text-sm flex items-center justify-between gap-3 flex-wrap">
          <span>Delete this document and its files? This can&apos;t be undone.</span>
          <span className="flex gap-2">
            <button onClick={() => setConfirming(false)} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1.5">
              Keep it
            </button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() => remove.mutate(doc.id, { onSuccess: () => (toast(`${doc.id} deleted.`), onClose()), onError: (err) => toast(errorMessage(err)) })}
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
        {doc.canManage && !confirming && (
          <>
            <Button onClick={() => setConfirming(true)}>
              <Trash2 size={14} /> Delete
            </Button>
            <Button variant="primary" onClick={onEdit}>
              <Pencil size={14} /> Change who can see it
            </Button>
          </>
        )}
      </div>
    </>
  );
}

export default function DocumentsPage() {
  const { user } = useConsoleAuth();
  const { data = [], isLoading, error } = useDocuments();
  const period = usePeriod();
  const [category, setCategory] = useState("");
  const [audience, setAudience] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; editing: StaffDocument | null }>({ open: false, editing: null });

  const canUpload = user?.role === "administrator" || user?.role === "hr-staff";
  const rows = data.filter(
    (d) =>
      period.includes(d.createdAt) &&
      (!category || d.category === category) &&
      (!audience || d.audience === audience) &&
      matches(search, [d.title, d.description, d.uploadedBy, d.id, d.files.map((f) => f.name).join(" ")]),
  );
  const shownFilters = [period.mode !== "all" && period.label, category, audience && (audience === "everyone" ? "all staff" : "selected people"), search.trim() && `search "${search.trim()}"`]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="19"
        title="Documents"
        description={
          canUpload
            ? "Upload policies, forms and other files, and choose who can see each one: all staff, or only the people you pick."
            : "Documents shared with you by HR and administrators."
        }
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="documents" ids={rows.map((d) => d.id)} filters={shownFilters} />
            {canUpload && (
              <Button variant="primary" onClick={() => setDialog({ open: true, editing: null })}>
                <Plus size={15} /> Upload document
              </Button>
            )}
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <PeriodFilter period={period} label="Uploaded in" />
          <FilterSelect label="Category" all="All categories" value={category} onChange={setCategory} options={[...DOCUMENT_CATEGORIES]} className="w-44" />
          <FilterSelect
            label="Shared with"
            all="Anyone"
            value={audience}
            onChange={setAudience}
            options={[
              { value: "everyone", label: "All staff" },
              { value: "selected", label: "Selected people" },
            ]}
            className="w-44"
          />
          <SearchFilter value={search} onChange={setSearch} placeholder="Title, file or uploader" />
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {error ? error.message : isLoading ? "Loading documents…" : data.length === 0 ? "No documents have been shared with you yet." : "No documents match."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Document</Th>
                <Th>Category</Th>
                <Th>Files</Th>
                <Th>Shared with</Th>
                <Th>Uploaded by</Th>
                <Th>Date</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr
                  key={d.id}
                  onClick={() => setSelected(d.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(d.id);
                    }
                  }}
                  tabIndex={0}
                  aria-label={`Open document ${d.title}`}
                  className="cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td>
                    <div className="font-medium">{d.title}</div>
                    {d.description && <div className="text-[11px] text-gray-500 truncate max-w-[320px]">{d.description}</div>}
                  </Td>
                  <Td>
                    <Tag tone="accent">{d.category}</Tag>
                  </Td>
                  <Td className="text-sm">
                    {d.files.length} {d.files.length === 1 ? "file" : "files"}
                    <div className="text-[11px] text-gray-500 truncate max-w-[200px]">{d.files[0]?.name}</div>
                  </Td>
                  <Td>
                    <Tag tone={d.audience === "everyone" ? "neutral" : "accent-2"}>{sharedLabel(d)}</Tag>
                  </Td>
                  <Td className="text-sm text-gray-600">{d.uploadedBy}</Td>
                  <Td className="text-sm whitespace-nowrap">{fmtDay(d.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <DocumentModal doc={data.find((d) => d.id === selected) ?? null} onClose={() => setSelected(null)} onEdit={(d) => (setSelected(null), setDialog({ open: true, editing: d }))} />
      <DocumentDialog editing={dialog.editing} open={dialog.open} onClose={() => setDialog({ open: false, editing: null })} />
    </div>
  );
}
