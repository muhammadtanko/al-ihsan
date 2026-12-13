import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { periodLabel, periodRange, shiftPeriod, startOfPeriod, type PeriodMode } from "../data/period";
import { Input, Select } from "./blueprint";

const MODES: { value: PeriodMode; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "all", label: "All time" },
];

// A week / month / all-time window. `includes` says whether a timestamp falls in it.
export function usePeriod() {
  const [mode, setModeState] = useState<PeriodMode>("all");
  const [start, setStart] = useState(() => startOfPeriod("month", new Date()));
  const range = periodRange(mode, start);
  return {
    // The window as the API takes it (both missing for all time).
    from: range?.from.toISOString(),
    to: range?.to.toISOString(),
    mode,
    label: periodLabel(mode, start),
    atCurrent: mode === "all" || start.getTime() >= startOfPeriod(mode, new Date()).getTime(),
    setMode(next: PeriodMode) {
      setModeState(next);
      if (next !== "all") setStart(startOfPeriod(next, new Date()));
    },
    shift(by: number) {
      if (mode !== "all") setStart((s) => shiftPeriod(mode, s, by));
    },
    includes(iso: string | null | undefined) {
      if (!range) return true;
      if (!iso) return false;
      const at = new Date(iso);
      return at >= range.from && at < range.to;
    },
  };
}

const Caption = ({ children }: { children: string }) => (
  <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">{children}</div>
);

export function PeriodFilter({ period, label = "Period" }: { period: ReturnType<typeof usePeriod>; label?: string }) {
  const arrow = "p-2 border border-[#2E324D]/20 bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 disabled:opacity-40 disabled:hover:bg-[#2E324D]/[0.07]";
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <Caption>{label}</Caption>
        <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label={label}>
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={period.mode === m.value}
              onClick={() => period.setMode(m.value)}
              className={`px-3 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                period.mode === m.value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {period.mode !== "all" && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => period.shift(-1)} className={arrow} aria-label={`Previous ${period.mode}`}>
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[150px] text-center text-sm font-medium text-[#2E324D]">{period.label}</span>
          <button type="button" onClick={() => period.shift(1)} disabled={period.atCurrent} className={arrow} aria-label={`Next ${period.mode}`}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export type Option = string | { value: string; label: string };

// A drop-down filter; the empty value means "no filter".
export function FilterSelect({
  label,
  all,
  value,
  onChange,
  options,
  className = "w-44",
}: {
  label: string;
  all: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  className?: string;
}) {
  return (
    <div className={className}>
      <Caption>{label}</Caption>
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{all}</option>
        {options.map((o) => {
          const { value: v, label: text } = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={v} value={v}>
              {text}
            </option>
          );
        })}
      </Select>
    </div>
  );
}

export function SearchFilter({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="w-full sm:w-64">
      <Caption>Search</Caption>
      <div className="relative">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <Input className="pl-8" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label="Search" />
      </div>
    </div>
  );
}

// Distinct non-empty values, sorted — for filters built from what is on screen.
export const distinct = (values: (string | null | undefined)[]) => [...new Set(values.filter(Boolean) as string[])].sort();

export const matches = (query: string, values: (string | null | undefined)[]) => {
  const q = query.trim().toLowerCase();
  return !q || values.some((v) => v?.toLowerCase().includes(q));
};

// A search box value once typing pauses — for filters the server applies.
export function useDebounced<T>(value: T, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
