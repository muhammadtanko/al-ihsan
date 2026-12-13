import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useDashboard, useReviewerKpis } from "../data/hooks";
import { fmtDuration, fmtN, statusTone } from "../data/utils";
import { ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { ExportButton } from "../components/ExportButton";
import { RequestDetailModal } from "../components/dialogs";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { PeriodFilter, usePeriod } from "../components/Filters";

// How each medical officer is doing, side by side: what they decided and how long it took.
function ReviewerPerformance() {
  const period = usePeriod();
  const dates: Record<string, string> = period.from && period.to ? { from: period.from, to: period.to } : {};
  const { data, isLoading, error } = useReviewerKpis(dates);
  const slow = (rate: number | null) => (rate === null ? "" : rate >= 80 ? "text-green-700" : rate >= 50 ? "text-amber-700" : "text-[#EC3338]");

  return (
    <Panel className="p-4">
      <div className="flex justify-between items-baseline mb-1">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h3 className="text-base m-0">Medical officer performance</h3>
          <ExportButton dataset="reviewers" params={dates} filters={period.mode === "all" ? undefined : `decided ${period.label}`} />
        </div>
        <span className="text-[11px] text-gray-500">time = from request to decision</span>
      </div>
      <div className="mb-3">
        <PeriodFilter period={period} label="Decisions made in" />
      </div>
      {isLoading && <p className="text-sm text-gray-500 py-4">Loading…</p>}
      {error && <p className="text-sm text-[#EC3338] py-4">{error.message}</p>}
      {data && data.length === 0 && <p className="text-sm text-gray-500 py-4">No medical officers yet.</p>}
      {data && data.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Officer</Th>
              <Th right>Codes decided</Th>
              <Th right>Approved</Th>
              <Th right>Avg time to decide</Th>
              <Th right>Avg review time</Th>
              <Th right>Within 24 h</Th>
              <Th right>Claims decided</Th>
              <Th right>Claims avg time</Th>
              <Th right>With them now</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((o) => (
              <tr key={o.id} className={o.status === "Disabled" ? "opacity-60" : undefined}>
                <Td>
                  <div className="font-medium">{o.name}</div>
                  <div className="text-[11px] text-gray-500">{o.title}</div>
                </Td>
                <Td right className="font-medium">
                  {o.codes.decided}
                  {period.mode === "all" && <div className="text-[11px] font-normal text-gray-500">{o.codes.last7Days} in 7 days</div>}
                </Td>
                <Td right>
                  {o.codes.approvalRate === null ? (
                    <span className="text-gray-300">—</span>
                  ) : (
                    <>
                      <span className="font-medium text-green-700">{o.codes.approvalRate}%</span>
                      <div className="text-[11px] text-gray-500">
                        {o.codes.approved} approved · {o.codes.rejected} rejected
                      </div>
                    </>
                  )}
                </Td>
                <Td right className="whitespace-nowrap">
                  {fmtDuration(o.codes.turnaround.avgHours)}
                </Td>
                <Td right className="whitespace-nowrap">
                  {fmtDuration(o.codes.reviewTime.avgHours)}
                </Td>
                <Td right className={`font-medium ${slow(o.codes.within24hRate)}`}>
                  {o.codes.within24hRate === null ? <span className="text-gray-300">—</span> : `${o.codes.within24hRate}%`}
                </Td>
                <Td right className="font-medium">
                  {o.claims.decided}
                </Td>
                <Td right className="whitespace-nowrap">
                  {fmtDuration(o.claims.turnaround.avgHours)}
                </Td>
                <Td right>
                  {o.codes.underReview + o.claims.underReview > 0 ? (
                    <Tag tone={statusTone("Under Review")}>{o.codes.underReview + o.claims.underReview}</Tag>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}

function StatCard({ label, value, meta }: { label: string; value: number | string; meta: string }) {
  return (
    <Panel className="p-3">
      <span className="text-[10px] uppercase tracking-wide text-[#5d7416]">{label}</span>
      <div className="text-3xl font-semibold text-[#2E324D] leading-none mt-1">{value}</div>
      <span className="text-[11px] text-gray-500">{meta}</span>
    </Panel>
  );
}

export default function DashboardPage() {
  const { requests, requestView } = useConsoleData();
  const { stats, isLoading, error } = useDashboard();
  const { user } = useConsoleAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);

  const canReview = user?.role === "administrator" || user?.role === "medical-officer";

  if (!stats) {
    return (
      <div className="space-y-4">
        <ModuleHeader n="01" title="Management Dashboard" description="Live tiles from the platform's data." />
        <Panel className="p-10 text-center text-sm text-gray-500">
          {isLoading ? "Loading the latest numbers…" : (error?.message ?? "The dashboard numbers aren't available.")}
        </Panel>
      </div>
    );
  }

  const { enrollees: enrolleeStats, review, codes } = stats;
  const apprPct = codes.approvalRate;

  const recent = requests.slice(0, 5).map((r) => requestView(r.id)!);

  return (
    <div className="space-y-4">
      <ModuleHeader
        n="01"
        title="Management Dashboard"
        description="Live tiles derive from the platform's data — enrol someone or approve a request and the numbers move."
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard label="Total enrollees" value={enrolleeStats.total} meta={`${enrolleeStats.viaWebsite} via website`} />
        <StatCard label="Active" value={enrolleeStats.active} meta="policies in force" />
        <StatCard
          label="About to expire"
          value={enrolleeStats.expiring.length}
          meta={`within ${enrolleeStats.expiringWithinDays} days`}
        />
        <StatCard label="Expired" value={enrolleeStats.expired} meta="need renewal" />
        <StatCard label="Pending payment" value={enrolleeStats.pendingPayment} meta="not yet activated" />
        <StatCard label="New enrollees" value={enrolleeStats.newLast30Days} meta="last 30 days" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Awaiting review"
          value={review.queueSize}
          meta={`${review.pendingRequests} pre authorisation code requests · ${review.pendingClaims} claims`}
        />
        <StatCard label="Claims pipeline" value={fmtN(review.claimsPipeline)} meta="submitted + under review + approved" />
        <StatCard label="Codes issued" value={codes.approved} meta={`${apprPct}% approval rate`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="p-4">
          <h3 className="text-base m-0">Code decisions — live</h3>
          <div className="flex h-2.5 border border-[#2E324D]/15 mt-2">
            <div style={{ width: `${apprPct}%`, background: "#A8D235" }} />
            <div style={{ width: `${100 - apprPct}%`, background: "#EC3338" }} />
          </div>
          <div className="flex gap-4 mt-2 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 inline-block bg-[#A8D235]" /> Approved {codes.approved}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 inline-block bg-[#EC3338]" /> Rejected {codes.rejected}
            </span>
          </div>
        </Panel>

        <Panel className="p-4">
          <h3 className="text-base m-0 mb-2">Enrollees by plan</h3>
          {enrolleeStats.byPlan.length === 0 && <p className="text-xs text-gray-400">No enrollees yet.</p>}
          {enrolleeStats.byPlan.map(({ plan, count: n }) => (
            <div key={plan} className="mb-2">
              <div className="flex justify-between text-xs mb-0.5">
                <span>{plan}</span>
                <span className="font-semibold">{n}</span>
              </div>
              <div className="h-1.5 bg-black/5">
                <div className="h-full bg-[#A8D235]" style={{ width: `${(n / enrolleeStats.total) * 100}%` }} />
              </div>
            </div>
          ))}
        </Panel>

        <Panel className="p-4">
          <h3 className="text-base m-0 mb-1.5">About to expire — within {enrolleeStats.expiringWithinDays} days</h3>
          {enrolleeStats.expiring.length === 0 && <p className="text-xs text-gray-400">Nothing expiring soon.</p>}
          {enrolleeStats.expiring.map((e) => (
            <div key={e.ref} className="flex justify-between items-center py-1.5 border-t border-black/5 text-sm">
              <div>
                <div className="font-medium">{e.name}</div>
                <div className="text-[11px] text-gray-500 font-mono">{e.ref}</div>
              </div>
              <Tag tone={statusTone("Expiring")}>{e.expires}</Tag>
            </div>
          ))}
          <p className="text-[11px] text-gray-500 mt-2">Pre-expiry reminder emails fire on this state.</p>
        </Panel>
      </div>

      <ReviewerPerformance />

      <Panel className="p-4">
        <div className="flex justify-between items-baseline mb-1">
          <h3 className="text-base m-0">Recent pre authorisation code requests</h3>
          <button onClick={() => navigate("/console/requests")} className="text-sm text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5">
            Open module 02
          </button>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Ref</Th>
              <Th>Enrollee</Th>
              <Th>Procedure</Th>
              <Th>Receiving facility</Th>
              <Th>Status</Th>
              <Th>Code</Th>
            </tr>
          </thead>
          <tbody>
            {recent.map((r) => (
              <tr key={r.id} onClick={() => setSelected(r.id)} className="cursor-pointer hover:bg-black/[0.03]">
                <Td mono>{r.id}</Td>
                <Td>{r.name}</Td>
                <Td>{r.proc}</Td>
                <Td>{r.recvName}</Td>
                <Td>
                  <Tag tone={r.tone}>{r.status}</Tag>
                </Td>
                <Td mono>{r.codeShow}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <RequestDetailModal
        requestId={selected}
        onClose={() => setSelected(null)}
        canReview={canReview}
        onOpenInQueue={(id) => navigate(`/console/queue?select=${id}`)}
      />
    </div>
  );
}
