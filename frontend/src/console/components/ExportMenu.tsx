import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button, type ButtonVariant } from "./blueprint";

export type ExportFormat = "csv" | "pdf";

// One Export button that offers both ways of getting a report: a CSV spreadsheet
// (for Excel) or a PDF document (to read, print or send).
export function ExportMenu({
  label = "Export",
  variant = "secondary",
  busy = false,
  disabled = false,
  onExport,
}: {
  label?: string;
  variant?: ButtonVariant;
  busy?: boolean;
  disabled?: boolean;
  onExport: (format: ExportFormat) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rightAligned, setRightAligned] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const choose = (format: ExportFormat) => {
    setOpen(false);
    onExport(format);
  };
  const item = "flex w-full items-start gap-2.5 px-3 py-2 text-left bg-gray-50 hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none";

  return (
    <div ref={box} className="relative inline-block">
      <Button
        variant={variant}
        onClick={() => {
          // Open toward the side that has room, so the menu never runs off the screen.
          const rect = box.current?.getBoundingClientRect();
          setRightAligned(!!rect && rect.left + 240 > window.innerWidth - 8);
          setOpen((o) => !o);
        }} loading={busy} disabled={disabled} aria-haspopup="menu" aria-expanded={open}>
        {!busy && <Download size={15} />} {busy ? "Exporting…" : label} {!busy && <ChevronDown size={14} className="-mr-0.5" />}
      </Button>
      {open && (
        <div role="menu" className={`absolute ${rightAligned ? "right-0" : "left-0"} top-full mt-1 z-40 w-60 border border-[#2E324D]/20 bg-white shadow-lg`}>
          <button type="button" role="menuitem" className={item} onClick={() => choose("csv")}>
            <FileSpreadsheet size={16} className="mt-0.5 shrink-0 text-[#5d7416]" />
            <span>
              <span className="block text-sm font-semibold text-[#2E324D]">CSV spreadsheet</span>
              <span className="block text-[11px] text-gray-500">All columns, opens in Excel</span>
            </span>
          </button>
          <button type="button" role="menuitem" className={`${item} border-t border-black/5`} onClick={() => choose("pdf")}>
            <FileText size={16} className="mt-0.5 shrink-0 text-[#EC3338]" />
            <span>
              <span className="block text-sm font-semibold text-[#2E324D]">PDF document</span>
              <span className="block text-[11px] text-gray-500">To read, print or share</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
