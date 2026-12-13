import { useEffect, useRef, useState } from "react";
import { Camera, Trash2, User } from "lucide-react";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024;

// A preview URL for a picked file, released again when the file changes.
export function usePreview(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function PhotoPicker({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const preview = usePreview(file);
  const [problem, setProblem] = useState<string | null>(null);

  const pick = (picked: File | undefined) => {
    if (!picked) return;
    if (!TYPES.includes(picked.type)) return setProblem("Choose a JPG, PNG or WebP picture.");
    if (picked.size > MAX_SIZE) return setProblem("The picture must be 5MB or smaller.");
    setProblem(null);
    onChange(picked);
  };

  return (
    <div>
      <span className="text-sm font-semibold text-[#2E324D]">Passport Photo</span>
      <div className="mt-1.5 flex items-center gap-4">
        <div className="w-24 h-24 shrink-0 rounded-xl border border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center">
          {preview ? (
            <img src={preview} alt="Your chosen photo" className="w-full h-full object-cover" />
          ) : (
            <User size={36} className="text-gray-300" aria-hidden />
          )}
        </div>
        <div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 bg-gray-100 text-sm font-semibold text-[#2E324D] hover:bg-gray-200"
            >
              <Camera size={16} /> {file ? "Change photo" : "Upload photo"}
            </button>
            {file && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-[#EC3338] bg-red-50 hover:bg-red-100"
              >
                <Trash2 size={15} /> Remove
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1.5">A clear picture of your face. JPG, PNG or WebP, up to 5MB.</p>
          {problem && (
            <p role="alert" className="text-xs text-[#EC3338] mt-1">
              {problem}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = ""; // picking the same file again still counts
        }}
      />
    </div>
  );
}
