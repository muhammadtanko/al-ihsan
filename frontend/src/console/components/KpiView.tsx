import { useState } from "react";
import { fmtDuration } from "../data/utils";
import { FieldLabel } from "./blueprint";
import type { ReviewerKpi, ReviewerKpis } from "../types";

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad" }) {
  const colour = tone === "good" ? "text-green-700" : tone === "warn" ? "text-amber-700" : tone === "bad" ? "text-[#EC3338]" : "text-[#2E324D]";
  return (
    <div className="border border-black/10 p-3">
      <div className="text-[10px] uppercase tracking-wide text-gray-500">{label}</div>
      <div className={`text-xl font-semibold leading-tight mt-0.5 ${colour}`}>{value}</div>
      {sub && <div className="text-[11px] text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );
}

// Decisions per day over the last two weeks.
function DailyBars({ daily }: { daily: ReviewerKpi["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.count));
  return (
    <div>
      <FieldLabel>Decisions per day — last 14 days</FieldLabel>
      <div className="flex items-end gap-1 h-16 mt-1" role="img" aria-label="Decisions per day over the last 14 days">
        {daily.map((d) => (
          <div key={d.date} className="flex-1 flex flex-col justify-end h-full" title={`${d.date}: ${d.count}`}>
            <div
              className={d.count ? "bg-[#A8D235]" : "bg-gray-200"}
              style={{ height: d.count ? `${Math.max(12, (d.count / max) * 100)}%` : "4px" }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-gray-400 mt-0.5">
        <span>{daily[0]?.date.slice(5)}</span>
        <span>today</span>
      </div>
    </div>
  );
}

// "within 24 h" is the service level: green when most are, red when few are.
const slaTone = (rate: number | null) => (rate === null ? undefined : rate >= 80 ? "good" : rate >= 50 ? "warn" : "bad");

export function KpiTiles({ kpi, noun }: { kpi: ReviewerKpi; noun: string }) {
  if (kpi.decided === 0 && kpi.underReview === 0) {
    return <p className="text-sm text-gray-500 py-3">No {noun} decided yet — figures appear after the first decision.</p>;
  }
  const t = kpi.turnaround;
  const r = kpi.reviewTime;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile label={`${noun} decided`} value={String(kpi.decided)} sub={`${kpi.last7Days} in 7 days · ${kpi.last30Days} in 30`} />
        <Tile
          label="Approved"
          value={String(kpi.approved)}
          sub={kpi.approvalRate === null ? undefined : `${kpi.approvalRate}% approved · ${kpi.rejected} rejected`}
          tone={kpi.approved ? "good" : undefined}
        />
        <Tile
          label="Avg time to decide"
          value={fmtDuration(t.avgHours)}
          sub={t.sample ? `median ${fmtDuration(t.medianHours)} · from request to decision` : undefined}
        />
        <Tile
          label="Avg review time"
          value={fmtDuration(r.avgHours)}
          sub={r.sample ? `median ${fmtDuration(r.medianHours)} · picked up to decision` : "not recorded for these yet"}
        />
        <Tile
          label="Decided within 24 h"
          value={kpi.within24hRate === null ? "—" : `${kpi.within24hRate}%`}
          sub="of request to decision"
          tone={slaTone(kpi.within24hRate)}
        />
        <Tile label="Fastest" value={fmtDuration(t.fastestHours)} sub="request to decision" />
        <Tile label="Slowest" value={fmtDuration(t.slowestHours)} sub="request to decision" />
        <Tile
          label="With them now"
          value={String(kpi.underReview)}
          sub={kpi.oldestUnderReviewHours === null ? "nothing waiting" : `oldest ${fmtDuration(kpi.oldestUnderReviewHours)}`}
          tone={kpi.oldestUnderReviewHours !== null && kpi.oldestUnderReviewHours > 24 ? "warn" : undefined}
        />
      </div>
      <DailyBars daily={kpi.daily} />
    </div>
  );
}

// A medical officer's performance on codes and on claims (switch between them).
export function KpiPanel({ kpis }: { kpis: ReviewerKpis }) {
  const [view, setView] = useState<"codes" | "claims">("codes");
  return (
    <div>
      <div className="inline-flex border border-[#2E324D]/20 mb-2" role="group" aria-label="Codes or claims">
        {(["codes", "claims"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
              view === v ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
            }`}
          >
            {v === "codes" ? "Pre authorisation code requests" : "Claims"} <span className="opacity-70 font-normal">{kpis[v].decided}</span>
          </button>
        ))}
      </div>
      <KpiTiles kpi={kpis[view]} noun={view === "codes" ? "Codes" : "Claims"} />
    </div>
  );
}
