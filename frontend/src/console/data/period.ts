// Week / month windows for report filters. Weeks run Monday to Sunday, in the
// viewer's local time; a window is [from, to) — `to` is the start of the next one.

export type PeriodMode = "week" | "month" | "all";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function startOfPeriod(mode: Exclude<PeriodMode, "all">, date: Date): Date {
  if (mode === "month") return new Date(date.getFullYear(), date.getMonth(), 1);
  const day = (date.getDay() + 6) % 7; // Monday = 0
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - day);
}

export function shiftPeriod(mode: Exclude<PeriodMode, "all">, start: Date, by: number): Date {
  return mode === "month"
    ? new Date(start.getFullYear(), start.getMonth() + by, 1)
    : new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * by);
}

export function periodRange(mode: PeriodMode, start: Date): { from: Date; to: Date } | null {
  return mode === "all" ? null : { from: start, to: shiftPeriod(mode, start, 1) };
}

export function periodLabel(mode: PeriodMode, start: Date): string {
  if (mode === "all") return "All time";
  if (mode === "month") return `${LONG_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const from = `${MONTHS[start.getMonth()]} ${start.getDate()}`;
  const to = `${start.getMonth() === end.getMonth() ? "" : `${MONTHS[end.getMonth()]} `}${end.getDate()}`;
  return `${from} – ${to}, ${end.getFullYear()}`;
}
