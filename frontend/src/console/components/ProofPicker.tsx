import { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";

export const MAX_PROOF_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

const size = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// Picks up to five PDFs / images (10 MB each) — e.g. a bank receipt or transfer
// confirmation. Picks accumulate, so files can be added one at a time.
export function ProofPicker({
  files,
  onChange,
  disabled = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const add = (picked: FileList | null) => {
    if (!picked) return;
    const next = [...files];
    let problem: string | null = null;
    for (const file of Array.from(picked)) {
      if (!ALLOWED.includes(file.type)) problem = `${file.name}: only PDF, PNG, JPG or WebP files are accepted.`;
      else if (file.size > MAX_BYTES) problem = `${file.name} is larger than 10 MB.`;
      else if (next.length >= MAX_PROOF_FILES) problem = `You can attach at most ${MAX_PROOF_FILES} files.`;
      else if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file);
    }
    setError(problem);
    onChange(next);
    if (input.current) input.current.value = ""; // allow picking the same file again after removing it
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(e) => add(e.target.files)}
      />
      <button
        type="button"
        disabled={disabled || files.length >= MAX_PROOF_FILES}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E324D] border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-3 py-1.5 hover:bg-[#2E324D]/15 disabled:opacity-40 disabled:hover:bg-[#2E324D]/[0.07]"
      >
        <Paperclip size={14} /> {files.length === 0 ? "Attach files" : "Add more"}
      </button>
      <span className="ml-2 text-[11px] text-gray-500">PDF or image · up to {MAX_PROOF_FILES} files · 10 MB each</span>

      {files.length > 0 && (
        <ul className="mt-2 border border-black/10 divide-y divide-black/5">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
              <Paperclip size={13} className="text-gray-400 shrink-0" />
              <span className="flex-1 min-w-0 truncate font-mono text-xs">{f.name}</span>
              <span className="text-[11px] text-gray-500 shrink-0">{size(f.size)}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((x) => x !== f))}
                className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338] shrink-0"
                aria-label={`Remove ${f.name}`}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-[#EC3338] mt-1.5">{error}</p>}
    </div>
  );
}
