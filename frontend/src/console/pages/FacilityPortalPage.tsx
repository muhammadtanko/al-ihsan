import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useApprovedCodes } from "../data/hooks";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { fmtDay, fmtN, statusTone } from "../data/utils";
import { Input, ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { ClaimDetailModal } from "../components/dialogs";
import { ClaimFormModal } from "../components/ClaimFormModal";
import { ExportButton } from "../components/ExportButton";
import type { ApprovedCode } from "../types";
import { FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";

export default function FacilityPortalPage() {
  const { claims, facilityById, loading } = useConsoleData();
  const { user } = useConsoleAuth();
  const { codes, isLoading: codesLoading } = useApprovedCodes();
  const [selected, setSelected] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<ApprovedCode | null>(null);
  const [search, setSearch] = useState("");
  const approvedIn = usePeriod();
  const submittedIn = usePeriod();
  const [status, setStatus] = useState("");
  const [claimSearch, setClaimSearch] = useState("");

  // A facility account is tied to one facility; the server only accepts and
  // returns claims for that facility.
  const facilityId = user!.facilityId ?? "";
  const facility = facilityById(facilityId);
  const myClaims = claims.filter((c) => c.facId === facilityId);

  const shown = codes.filter((c) => approvedIn.includes(c.approvedAt) && matches(search, [c.code, c.name, c.kad, c.proc, c.dx]));
  const shownClaims = myClaims.filter(
    (c) =>
      submittedIn.includes(c.createdIso) &&
      (!status || c.status === status) &&
      matches(claimSearch, [c.id, c.name, c.kad, c.dx, c.linked]),
  );

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="10"
        title="Facility Portal — Submit Claims"
        description="A claim can only be raised against an approved authorisation code. Click a code to open its claim form, with the enrollee and service already filled in."
        action={
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wide text-gray-500">Submitting as</div>
            <div className="font-medium text-[#2E324D]">{facility.name}</div>
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
          <div>
            <h3 className="text-base mt-1 mb-0">Approved codes</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {codes.length} approved {codes.length === 1 ? "code" : "codes"} for {facility.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <ExportButton dataset="requests" ids={shown.map((c) => c.id)} filters={["approved codes", approvedIn.mode !== "all" && approvedIn.label, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ")} label="Export codes" />
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, number, service"
              aria-label="Search approved codes"
            />
          </div>
          </div>
        </div>

        <div className="mb-2">
          <PeriodFilter period={approvedIn} label="Approved in" />
        </div>

        {shown.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {codesLoading
              ? "Loading your approved codes…"
              : codes.length === 0
                ? "No approved codes issued to this facility yet. Claims are submitted by the receiving facility, the one named on the approved code. Codes you requested for a patient going to another facility appear on that facility's page."
                : "No codes match your search."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Enrollee</Th>
                <Th>Service</Th>
                <Th>Plan</Th>
                <Th>Approved</Th>
                <Th>Claims</Th>
                <Th>
                  <span className="sr-only">Submit a claim</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setClaiming(c)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setClaiming(c);
                    }
                  }}
                  tabIndex={0}
                  title="Click to submit a claim for this code"
                  aria-label={`Submit a claim for code ${c.code}, ${c.name}`}
                  className="group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td mono className="font-semibold">
                    {c.code}
                  </Td>
                  <Td>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{c.kad}</div>
                  </Td>
                  <Td className="text-sm max-w-[260px]">
                    <div className="truncate">{c.proc}</div>
                    <div className="text-[11px] text-gray-500 truncate">{c.dx}</div>
                  </Td>
                  <Td className="text-sm">{c.plan}</Td>
                  <Td className="text-sm whitespace-nowrap">{fmtDay(c.approvedAt)}</Td>
                  <Td className="text-xs whitespace-nowrap">
                    {c.claims === 0 ? (
                      <span className="text-gray-400">None yet</span>
                    ) : (
                      <Tag tone="info">
                        {c.claims} submitted
                      </Tag>
                    )}
                  </Td>
                  <Td right>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#5d7416] opacity-60 group-hover:opacity-100 group-focus:opacity-100 whitespace-nowrap">
                      Submit claim <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <Panel className="p-3">
        <div className="flex justify-between items-baseline mb-1">
          <h3 className="text-base mt-1 mb-0">Claims from {facility.name}</h3>
          <span className="flex items-center gap-3">
            <span className="text-[11px] text-gray-500">{myClaims.length} on record</span>
            <ExportButton
              dataset="claims"
              ids={shownClaims.map((c) => c.id)}
              filters={[submittedIn.mode !== "all" && submittedIn.label, status, claimSearch.trim() && `search "${claimSearch.trim()}"`].filter(Boolean).join(", ")}
              label="Export claims"
            />
          </span>
        </div>
        {myClaims.length > 0 && (
          <div className="flex flex-wrap items-end gap-3 mb-3">
            <PeriodFilter period={submittedIn} label="Submitted in" />
            <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Submitted", "Under Review", "Approved", "Paid", "Rejected"]} className="w-40" />
            <SearchFilter value={claimSearch} onChange={setClaimSearch} placeholder="Ref, name, number, service" />
          </div>
        )}
        {myClaims.length > 0 && shownClaims.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No claims match these filters.</p>}

        {myClaims.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500">
            {loading ? "Loading…" : "No claims from this facility yet — click an approved code above to submit the first."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Ref</Th>
                <Th>Enrollee</Th>
                <Th>Service</Th>
                <Th right>Amount</Th>
                <Th>Linked code</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {shownClaims.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setSelected(c.id)}
                  className="cursor-pointer transition-colors hover:bg-[#A8D235]/20"
                  title="Click to open"
                >
                  <Td mono>{c.id}</Td>
                  <Td>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-[11px] text-gray-500 font-mono">{c.kad}</div>
                  </Td>
                  <Td className="text-sm">{c.dx}</Td>
                  <Td right className="font-medium">
                    {fmtN(c.amount)}
                  </Td>
                  <Td mono>{c.linked}</Td>
                  <Td>
                    <Tag tone={statusTone(c.status)}>{c.status}</Tag>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <ClaimFormModal code={claiming} onClose={() => setClaiming(null)} />
      <ClaimDetailModal claimId={selected} onClose={() => setSelected(null)} canReview={false} canPay={false} />
    </div>
  );
}
