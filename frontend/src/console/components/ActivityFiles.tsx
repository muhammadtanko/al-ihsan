import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, ImagePlus, Upload, X } from "lucide-react";
import { http } from "../../lib/http";
import type { Attachments } from "../data/activities";

const MB = 1024 * 1024;
const KINDS = {
  reports: { max: 3, size: 10 * MB, accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx", ok: /\.(pdf|docx?|xlsx?|pptx?)$/i },
  images: { max: 10, size: 5 * MB, accept: "image/jpeg,image/png,image/webp", ok: /\.(jpe?g|png|webp)$/i },
};

export const fileSize = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// Object URLs for files picked but not yet uploaded, released when the list changes.
function usePreviews(files: File[]) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

// Picks the report documents and pictures to attach. Picks accumulate.
export function AttachmentPicker({ value, onChange }: { value: Attachments; onChange: (next: Attachments) => void }) {
  const reportInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const previews = usePreviews(value.images);

  const add = (kind: keyof Attachments, picked: FileList | null) => {
    if (!picked) return;
    const rule = KINDS[kind];
    const next = [...value[kind]];
    let issue: string | null = null;
    for (const file of Array.from(picked)) {
      if (!rule.ok.test(file.name)) issue = `${file.name}: that file type isn't accepted.`;
      else if (file.size > rule.size) issue = `${file.name} is larger than ${rule.size / MB} MB.`;
      else if (next.length >= rule.max) issue = `At most ${rule.max} ${kind} at a time.`;
      else if (!next.some((f) => f.name === file.name && f.size === file.size)) next.push(file);
    }
    setProblem(issue);
    onChange({ ...value, [kind]: next });
  };
  const remove = (kind: keyof Attachments, file: File) => onChange({ ...value, [kind]: value[kind].filter((f) => f !== file) });

  const button = "inline-flex items-center gap-1.5 text-sm font-semibold text-[#2E324D] border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-3 py-1.5 hover:bg-[#2E324D]/15";
  const input = (kind: keyof Attachments, ref: React.RefObject<HTMLInputElement | null>) => (
    <input
      ref={ref}
      type="file"
      multiple
      hidden
      data-kind={kind}
      accept={KINDS[kind].accept}
      onChange={(e) => {
        add(kind, e.target.files);
        e.target.value = ""; // picking the same file again still counts
      }}
    />
  );

  return (
    <div className="space-y-3">
      <div>
        <div className="text-[13px] font-medium text-[#2E324D] mb-1">Report</div>
        {input("reports", reportInput)}
        <button type="button" className={button} onClick={() => reportInput.current?.click()}>
          <Upload size={14} /> Upload report
        </button>
        <span className="ml-2 text-[11px] text-gray-500">PDF, Word, Excel or PowerPoint · up to 3 · 10 MB each</span>
        {value.reports.length > 0 && (
          <ul className="mt-2 border border-black/10 divide-y divide-black/5">
            {value.reports.map((f) => (
              <li key={`${f.name}-${f.size}`} className="flex items-center gap-2 px-2.5 py-1.5 text-sm">
                <FileText size={14} className="text-gray-400 shrink-0" />
                <span className="flex-1 min-w-0 truncate">{f.name}</span>
                <span className="text-[11px] text-gray-500 shrink-0">{fileSize(f.size)}</span>
                <button type="button" onClick={() => remove("reports", f)} className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338]" aria-label={`Remove ${f.name}`}>
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="text-[13px] font-medium text-[#2E324D] mb-1">Images</div>
        {input("images", imageInput)}
        <button type="button" className={button} onClick={() => imageInput.current?.click()}>
          <ImagePlus size={14} /> Attach images
        </button>
        <span className="ml-2 text-[11px] text-gray-500">JPG, PNG or WebP · up to 10 · 5 MB each</span>
        {value.images.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {value.images.map((f, i) => (
              <li key={`${f.name}-${f.size}`} className="relative w-20 h-20 border border-black/10">
                <img src={previews[i]} alt={f.name} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => remove("images", f)}
                  className="absolute top-0.5 right-0.5 bg-white/90 p-0.5 text-[#2E324D] hover:text-[#EC3338]"
                  aria-label={`Remove ${f.name}`}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {problem && (
        <p role="alert" className="text-xs text-[#EC3338]">
          {problem}
        </p>
      )}
    </div>
  );
}

// A saved picture. It's private, so it is fetched with the signed-in token.
export function ActivityImage({ activityId, fileId, name }: { activityId: string; fileId: string; name: string }) {
  const { data, isError } = useQuery({
    queryKey: ["console", "activity-image", activityId, fileId],
    queryFn: () => http.blob(`/activity/${activityId}/file/${fileId}`),
    staleTime: 5 * 60_000,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) return setUrl(null);
    const next = URL.createObjectURL(data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);

  if (!url) {
    return <span className="w-full h-full flex items-center justify-center text-[11px] text-gray-400 bg-gray-50">{isError ? "Unavailable" : "Loading…"}</span>;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" title={`Open ${name}`} className="block w-full h-full">
      <img src={url} alt={name} className="w-full h-full object-cover" />
    </a>
  );
}
