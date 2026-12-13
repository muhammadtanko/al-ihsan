// Colours carry meaning across the console:
//   success (green)  — approved, active, confirmed, delivered, accredited
//   info (blue)      — under review, sent
//   warning (amber)  — waiting on someone: pending, submitted, queued, on leave
//   orange           — about to run out (expiring)
//   danger (red)     — rejected, failed, expired, suspended, disabled
//   teal             — paid (done and settled)
// "accent", "accent-2", "neutral" and "outline" are for labels that aren't statuses (roles, tiers, sources).
export type Tone = "accent" | "accent-2" | "neutral" | "outline" | "success" | "info" | "warning" | "orange" | "danger" | "teal";

export function fmtN(n: number): string {
  return "₦" + n.toLocaleString();
}

export function pad6(n: number): string {
  return String(n).padStart(6, "0");
}

export function isReqId(id: string): boolean {
  return id.startsWith("CR");
}

const STATUS_TONE: Record<string, Tone> = {
  // code requests and claims
  Pending: "warning",
  Submitted: "warning",
  "Under Review": "info",
  Approved: "success",
  Paid: "teal",
  Rejected: "danger",
  Reconsideration: "orange",
  // enrollees
  Active: "success",
  Expiring: "orange",
  Expired: "danger",
  "Pending Payment": "warning",
  // money
  Confirmed: "success",
  Failed: "danger",
  // facilities and people
  Accredited: "success",
  Suspended: "danger",
  Disabled: "danger",
  "On leave": "warning",
  // messages
  Delivered: "success",
  Sent: "info",
  "Sent — manual": "info",
  "Not sent": "warning",
  Queued: "warning",
};

export function statusTone(status: string): Tone {
  return STATUS_TONE[status] ?? "neutral";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const EXPIRY_ALERT_MONTHS = 2;

// Days left on a policy that runs out within the next two months; null for anything
// further off, already expired, or without an expiry date.
export function daysToExpirySoon(expiresAt: string | null | undefined, now = new Date()): number | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt);
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() + EXPIRY_ALERT_MONTHS);
  if (Number.isNaN(end.getTime()) || end < now || end >= limit) return null;
  return Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
}

export const expiresIn = (days: number) => (days <= 1 ? "Expires within a day" : `Expires in ${days} days`);

// "Jul 30, 2026" — dates only (policy periods, ledger days). "—" when absent.
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

// "Aug 1, 08:41" for moments in the current year (with the year otherwise), or
// "Just now" within the last minute — used for audit-style timestamps.
export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (Math.abs(Date.now() - d.getTime()) < 60_000) return "Just now";
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const year = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${year}, ${time}`;
}

// "42 min", "3 h 20 min", "2 d 4 h" — for how long something took. "—" when there's no figure.
export function fmtDuration(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return "—";
  const total = Math.round(hours * 60);
  if (total < 1) return "< 1 min";
  if (total < 60) return `${total} min`;
  if (total < 24 * 60) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const d = Math.floor(total / (24 * 60));
  const h = Math.round((total - d * 24 * 60) / 60);
  return h ? `${d} d ${h} h` : `${d} d`;
}
