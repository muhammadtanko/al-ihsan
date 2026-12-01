import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { fmtN, statusTone, type Tone } from "../data/utils";
import { Input, ModuleHeader, Panel, Select, Table, Tag, Td, Th } from "../components/blueprint";
import { ClaimDetailModal } from "../components/dialogs";
import type { ClaimStatus } from "../types";

type Filter = "all" | ClaimStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "Submitted", label: "Submitted" },
  { value: "Under Review", label: "Under review" },
  { value: "Approved", label: "Approved" },
  { value: "Paid", label: "Paid" },
  { value: "Rejected", label: "Rejected" },
];

// The coloured dot beside each filter matches that status's colour everywhere else.
const DOT: Partial<Record<Tone, string>> = {
  warning: "bg-amber-500",
  info: "bg-blue-500",
  success: "bg-green-500",
  teal: "bg-teal-500",
  danger: "bg-red-500",
};

export default function ClaimsPage() {
  const { claims, claimView, facilities, loading } = useConsoleData();
  const { user } = useConsoleAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [facilityId, setFacilityId] = useState("");
  const [search, setSearch] = useState("");

  const canReview = user?.role === "administrator" || user?.role === "medical-officer";
  const canPay = user?.role === "administrator";

  const all = useMemo(() => claims.map((c) => claimView(c.id)!), [claims, claimView]);

  const counts = useMemo(() => {
    const byStatus = (s: ClaimStatus) => all.filter((c) => c.status === s).length;
    return {
      all: all.length,
      Submitted: byStatus("Submitted"),
      "Under Review": byStatus("Under Review"),
      Approved: byStatus("Approved"),
      Paid: byStatus("Paid"),
      Rejected: byStatus("Rejected"),
    } satisfies Record<Filter, number>;
  }, [all]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter(
      (c) =>
        (filter === "all" || c.status === filter) &&
        (!facilityId || c.facId === facilityId) &&
        (!q || [c.id, c.name, c.kad, c.facName, c.dx, c.linked].some((v) => v.toLowerCase().includes(q))),
    );
  }, [all, filter, facilityId, search]);

  const total = rows.reduce((a, c) => a + c.amount, 0);
  const filtered = filter !== "all" || !!facilityId || !!search.trim();

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="04"
        title="Claims Management"
        description="Submitted → Under Review → Approved / Rejected → Paid. Clinical decisions happen in the review queue; payment is recorded here. Click a claim to open it."
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div className="inline-flex flex-wrap border border-[#2E324D]/20" role="group" aria-label="Status">
            {FILTERS.map((f) => {
              const dot = f.value === "all" ? null : DOT[statusTone(f.value)];
              const on = filter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(f.value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                    on ? "bg-[#2E324D] text-white" : "bg-white text-[#2E324D] hover:bg-black/5"
                  }`}
                >
                  {dot && <span className={`inline-block w-2 h-2 rounded-full ${dot}`} />}
                  {f.label} <span className="opacity-70 font-normal">{counts[f.value]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              aria-label="Facility"
              className="sm:w-56"
            >
              <option value="">All facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <Input
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, name, number, service"
                aria-label="Search claims"
              />
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {loading
              ? "Loading claims…"
              : all.length === 0
                ? "No claims yet."
                : "No claims match these filters."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Ref</Th>
                <Th>Enrollee</Th>
                <Th>Facility</Th>
                <Th>Service</Th>
                <Th right>Amount</Th>
                <Th>Linked code</Th>
                <Th>Docs</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Open</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(c.id);
                    }
                  }}
                  tabIndex={0}
                  title="Click to open"
                  aria-label={`Open claim ${c.id} for ${c.name}`}
                  className="group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td mono>{c.id}</Td>
                  <Td>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-[11px] text-gray-500 font-mono">
                      {c.kad} {c.verified ? "· verified" : "· unverified"}
                    </div>
                  </Td>
                  <Td className="text-sm">{c.facName}</Td>
                  <Td className="text-sm max-w-[260px]">
                    <div className="truncate">{c.dx}</div>
                  </Td>
                  <Td right className="font-medium whitespace-nowrap">
                    {c.amountFmt}
                  </Td>
                  <Td mono>{c.linked}</Td>
                  <Td className="text-xs text-gray-500 whitespace-nowrap">{c.docsN}</Td>
                  <Td>
                    <Tag tone={c.tone}>{c.status}</Tag>
                  </Td>
                  <Td right>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#5d7416] opacity-60 group-hover:opacity-100 group-focus:opacity-100">
                      Open <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#2E324D]/20">
                <td colSpan={4} className="py-2.5 px-2 text-sm font-semibold text-[#2E324D]">
                  {filtered ? "Shown" : "All claims"} · {rows.length} {rows.length === 1 ? "claim" : "claims"}
                </td>
                <td className="py-2.5 px-2 text-right text-base font-bold text-[#2E324D] whitespace-nowrap">{fmtN(total)}</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </Table>
        )}
      </Panel>

      <ClaimDetailModal
        claimId={selected}
        onClose={() => setSelected(null)}
        canReview={canReview}
        canPay={canPay}
        onOpenInQueue={(id) => navigate(`/console/queue?select=${id}`)}
      />
    </div>
  );
}
