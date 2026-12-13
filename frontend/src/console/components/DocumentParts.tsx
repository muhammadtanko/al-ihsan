import { useMemo, useRef, useState } from "react";
import { FileText, Paperclip, Search, X } from "lucide-react";
import { ROLE_LABEL } from "../access/usersStore";
import { fileSize } from "./ActivityFiles";
import type { Audience, Person } from "../data/documents";
import type { ConsoleRole } from "../types";

const MB = 1024 * 1024;
export const MAX_FILES = 5;
const MAX_SIZE = 25 * MB;
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.webp";
const OK = /\.(pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|webp)$/i;

// Picks up to five files; picks accumulate.
export function FilesPicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const add = (picked: FileList | null) => {
    if (!picked) return;
    const next = [...files];
    let issue: string | null = null;
    for (const file of Array.from(picked)) {
      if (!OK.test(file.name)) issue = `${file.name}: that type of file isn't accepted.`;
      else if (file.size > MAX_SIZE) issue = `${file.name} is larger than 25 MB.`;
      else if (next.length >= MAX_FILES) issue = `At most ${MAX_FILES} files in one document.`;
      else if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file);
    }
    setProblem(issue);
    onChange(next);
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = ""; // picking the same file again still counts
        }}
      />
      <button
        type="button"
        disabled={files.length >= MAX_FILES}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E324D] border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-3 py-1.5 hover:bg-[#2E324D]/15 disabled:opacity-40"
      >
        <Paperclip size={14} /> {files.length === 0 ? "Choose files" : "Add more"}
      </button>
      <span className="ml-2 text-[11px] text-gray-500">PDF, Word, Excel, PowerPoint, text, CSV or image · up to {MAX_FILES} · 25 MB each</span>
      {files.length > 0 && (
        <ul className="mt-2 border border-black/10 divide-y divide-black/5">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
              <FileText size={14} className="text-gray-400 shrink-0" />
              <span className="flex-1 min-w-0 truncate">{f.name}</span>
              <span className="text-[11px] text-gray-500 shrink-0">{fileSize(f.size)}</span>
              <button type="button" onClick={() => onChange(files.filter((x) => x !== f))} className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338]" aria-label={`Remove ${f.name}`}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="text-xs text-[#EC3338] mt-1.5">
          {problem}
        </p>
      )}
    </div>
  );
}

// Who a document is for: all staff, or people picked from a list.
export function AudiencePicker({
  audience,
  recipientIds,
  people,
  loading,
  onChange,
  error,
}: {
  audience: Audience;
  recipientIds: string[];
  people: Person[];
  loading?: boolean;
  onChange: (next: { audience: Audience; recipientIds: string[] }) => void;
  error?: string;
}) {
  const [search, setSearch] = useState("");
  const chosen = useMemo(() => new Set(recipientIds), [recipientIds]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return people.filter((p) => !q || [p.name, p.title, p.dept].some((v) => v.toLowerCase().includes(q)));
  }, [people, search]);

  const toggle = (id: string) => onChange({ audience, recipientIds: chosen.has(id) ? recipientIds.filter((x) => x !== id) : [...recipientIds, id] });
  const setShown = (on: boolean) => {
    const ids = new Set(recipientIds);
    shown.forEach((p) => (on ? ids.add(p.id) : ids.delete(p.id)));
    onChange({ audience, recipientIds: [...ids] });
  };
  const choice = (value: Audience, label: string, hint: string) => (
    <label className={`flex items-start gap-2 border px-3 py-2 cursor-pointer ${audience === value ? "border-[#A8D235] bg-[#A8D235]/15" : "border-[#2E324D]/20 bg-white"}`}>
      <input type="radio" name="audience" className="mt-1 accent-[#2E324D]" checked={audience === value} onChange={() => onChange({ audience: value, recipientIds })} />
      <span>
        <span className="block text-sm font-semibold text-[#2E324D]">{label}</span>
        <span className="block text-[11px] text-gray-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <div>
      <div className="text-[13px] font-medium text-[#2E324D] mb-1">Who can see it</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {choice("everyone", "All staff", "Everyone with a staff login")}
        {choice("selected", "Selected people", "Only the people you choose")}
      </div>
      {audience === "selected" && (
        <div className={`mt-2 border ${error ? "border-[#EC3338]" : "border-black/10"}`}>
          <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-black/10 bg-gray-50">
            <Search size={13} className="text-gray-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a person"
              aria-label="Find a person"
              className="flex-1 bg-transparent text-sm outline-none"
            />
            <button type="button" onClick={() => setShown(true)} className="text-[11px] font-semibold text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5 whitespace-nowrap">
              Select shown
            </button>
            <button type="button" onClick={() => setShown(false)} className="text-[11px] font-semibold text-gray-600 font-semibold bg-gray-100 hover:bg-gray-200 px-2 py-0.5 whitespace-nowrap">
              Clear shown
            </button>
          </div>
          <ul className="max-h-48 overflow-y-auto divide-y divide-black/5">
            {loading && <li className="px-3 py-3 text-sm text-gray-500">Loading staff…</li>}
            {!loading && shown.length === 0 && <li className="px-3 py-3 text-sm text-gray-500">No one matches.</li>}
            {shown.map((p) => (
              <li key={p.id}>
                <label className="flex items-center gap-2.5 px-3 py-1.5 cursor-pointer hover:bg-black/[0.03]">
                  <input type="checkbox" className="accent-[#2E324D]" checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
                  <span className="flex-1 min-w-0">
                    <span className="text-sm font-medium text-[#2E324D]">{p.name}</span>
                    <span className="block text-[11px] text-gray-500">{ROLE_LABEL[p.role as ConsoleRole] ?? p.role}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="px-3 py-1.5 border-t border-black/10 text-[11px] text-gray-500">
            {recipientIds.length} {recipientIds.length === 1 ? "person" : "people"} chosen. You and administrators can always see it.
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[11px] font-medium text-[#EC3338] mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
