import { useState } from "react";
import { fmtWhen } from "../data/utils";
import { statusTone } from "../data/utils";
import { FieldLabel, Table, Tag, Td, Th } from "./blueprint";
import type { CodeGroup, CodeStats, CodeSummary } from "../types";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { ExportButton } from "./ExportButton";
import { matches, PeriodFilter, SearchFilter, usePeriod } from "./Filters";

// The share of decided requests that were approved and rejected — a split bar plus the
// counts underneath. Nothing decided yet shows a note instead of a misleading 0%.
export function CodeStatsCard({ title, subtitle, stats }: { title: string; subtitle?: string; stats: CodeStats }) {
  const none = stats.decided === 0;
  return (
    <div className="border border-black/10 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <FieldLabel>{title}</FieldLabel>
        <span className="text-[11px] text-gray-500">{stats.total} {stats.total === 1 ? "request" : "requests"} in all</span>
      </div>
      {subtitle && <div className="text-[11px] text-gray-500 -mt-0.5 mb-1">{subtitle}</div>}

      {none ? (
        <p className="text-sm text-gray-500 py-2">
          Nothing decided yet.
          {stats.total > 0 && ` ${stats.pending + stats.underReview} still waiting for a decision.`}
        </p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-4 mt-1">
            <div>
              <div className="text-2xl font-semibold leading-none text-green-700">{stats.approvalRate}%</div>
              <div className="text-[11px] text-gray-500 mt-1">approved · {stats.approved}</div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-semibold leading-none text-[#EC3338]">{stats.rejectionRate}%</div>
              <div className="text-[11px] text-gray-500 mt-1">rejected · {stats.rejected}</div>
            </div>
          </div>
          <div
            className="flex h-2.5 mt-2 overflow-hidden bg-gray-100"
            role="img"
            aria-label={`${stats.approvalRate}% approved, ${stats.rejectionRate}% rejected`}
          >
            <div className="bg-green-500" style={{ width: `${stats.approvalRate}%` }} />
            <div className="bg-[#EC3338]" style={{ width: `${stats.rejectionRate}%` }} />
          </div>
          <div className="text-[11px] text-gray-500 mt-1.5">
            of {stats.decided} decided
            {stats.pending + stats.underReview > 0 && ` · ${stats.pending} pending · ${stats.underReview} under review`}
          </div>
        </>
      )}
    </div>
  );
}

type Show = "all" | "Approved" | "Rejected";

// The decided codes in a table with an All / Approved / Rejected switch. `context`
// says what the extra column is about: who decided it, or who recorded it.
export function CodesList({
  group,
  emptyText = "No approved or rejected codes yet.",
}: {
  group: CodeGroup;
  emptyText?: string;
}) {
  const [show, setShow] = useState<Show>("all");
  const [search, setSearch] = useState("");
  const period = usePeriod();
  const { screens } = useConsoleAuth();
  const canExport = (["requests", "queue", "dashboard", "facility-portal"] as const).some((s) => screens.includes(s));

  const inView = group.items.filter(
    (r) => period.includes(r.reviewedAt) && matches(search, [r.id, r.name, r.kad, r.code, r.proc, r.dx, r.clinicalInvestigation, r.refName, r.recvName]),
  );
  const rows = inView.filter((r) => show === "all" || r.status === show);
  const narrowed = period.mode !== "all" || !!search.trim();
  const tabs: { value: Show; label: string; n: number }[] = [
    { value: "all", label: "All", n: inView.length },
    { value: "Approved", label: "Approved", n: narrowed ? inView.filter((r) => r.status === "Approved").length : group.stats.approved },
    { value: "Rejected", label: "Rejected", n: narrowed ? inView.filter((r) => r.status === "Rejected").length : group.stats.rejected },
  ];

  if (group.items.length === 0) return <p className="text-sm text-gray-500 py-3">{emptyText}</p>;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-2">
        <PeriodFilter period={period} label="Decided in" />
        <SearchFilter value={search} onChange={setSearch} placeholder="Ref, name, code, facility" />
        {canExport && (
          <span className="ml-auto">
            <ExportButton
              dataset="requests"
              ids={rows.map((r) => r.id)}
              filters={[show !== "all" && show, period.mode !== "all" && `decided ${period.label}`, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ")}
            />
          </span>
        )}
      </div>
      <div className="inline-flex border border-[#2E324D]/20 mb-2" role="group" aria-label="Outcome">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={show === t.value}
            onClick={() => setShow(t.value)}
            className={`px-3 py-1 text-xs font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
              show === t.value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
            }`}
          >
            {t.label} <span className="opacity-70 font-normal">{t.n}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-3">None in this view.</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Ref</Th>
              <Th>Enrollee</Th>
              <Th>Request</Th>
              <Th>Route</Th>
              <Th>Outcome</Th>
              <Th>Code / reason</Th>
              <Th>Decided</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: CodeSummary) => (
              <tr key={r.id} className="align-top">
                <Td mono>{r.id}</Td>
                <Td>
                  <div className="font-medium text-sm">{r.name}</div>
                  <div className="text-[11px] text-gray-500 font-mono">{r.kad}</div>
                </Td>
                <Td className="text-sm max-w-[200px]">
                  {r.items.map((i) => (
                    <div key={i.id} className={i.status === "Rejected" ? "line-through text-gray-400" : ""} title={i.reason ?? undefined}>
                      {i.name}
                    </div>
                  ))}
                  <div className="text-[11px] text-gray-500">{r.dx}</div>
                  {r.clinicalInvestigation && (
                    <div className="text-[11px] text-gray-400 italic line-clamp-2" title={r.clinicalInvestigation}>
                      {r.clinicalInvestigation}
                    </div>
                  )}
                </Td>
                <Td className="text-xs">
                  {r.refName} → <strong>{r.recvName}</strong>
                </Td>
                <Td>
                  <Tag tone={statusTone(r.status)}>{r.status}</Tag>
                </Td>
                <Td className="text-xs max-w-[180px]">
                  {r.status === "Approved" ? (
                    <span className="font-mono text-sm">{r.code}</span>
                  ) : (
                    <span className="text-red-700">{r.reason ?? "—"}</span>
                  )}
                </Td>
                <Td className="text-xs text-gray-600 whitespace-nowrap">
                  {r.reviewedAt ? fmtWhen(r.reviewedAt) : "—"}
                  <div className="text-[11px] text-gray-500">{r.reviewedBy}</div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
