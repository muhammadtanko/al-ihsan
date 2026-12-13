import { useState } from "react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { NAV_DEFS } from "../data/nav";
import { useFacilityCodes, useUserCodes, useUserKpi } from "../data/hooks";
import { statusTone } from "../data/utils";
import { ROLE_LABEL, type ManagedUser } from "../access/usersStore";
import { errorMessage } from "../../lib/http";
import { CodeStatsCard, CodesList } from "./CodesView";
import { KpiPanel } from "./KpiView";
import { Info, Section } from "./dialogs";
import { FieldLabel, Modal, Tag } from "./blueprint";
import type { CodeGroup, Facility } from "../types";

const pageLabel = (id: string) => NAV_DEFS.find(([, screen]) => screen === id)?.[2] ?? id;

function CloseRow({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex justify-end mt-4 pt-3 border-t border-black/10">
      <button onClick={onClose} className="text-sm font-semibold text-[#5d7416] bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-3 py-2">
        Close
      </button>
    </div>
  );
}

function CodesBlock({ title, subtitle, group, emptyText }: { title: string; subtitle?: string; group: CodeGroup; emptyText: string }) {
  return (
    <div className="mt-3 space-y-2">
      <CodeStatsCard title={title} subtitle={subtitle} stats={group.stats} />
      <CodesList group={group} emptyText={emptyText} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// A person: their details, and the approved and rejected codes tied to them.
// ---------------------------------------------------------------------------

export function UserInfoModal({ user, onClose }: { user: ManagedUser | null; onClose: () => void }) {
  const { facilityById } = useConsoleData();
  const codes = useUserCodes(user?.id ?? null);
  const kpi = useUserKpi(user?.id ?? null);

  const role = user?.role;
  // Medical officers decide codes; desk officers and facility accounts record them. Administrators can do both.
  const decides = role === "medical-officer" || role === "administrator";
  const records = role === "desk-officer" || role === "facility" || role === "administrator";
  const data = codes.data;
  const showDecided = !!data && (decides || data.decided.stats.total > 0);
  const showRequested = !!data && (records || data.requested.stats.total > 0);

  return (
    <Modal open={!!user} onClose={onClose} width="860px">
      {user && (
        <>
          <div className="flex items-center gap-2 flex-wrap pr-2">
            <h2 className="text-xl text-[#2E324D] m-0">{user.name}</h2>
            <Tag tone="accent-2">{ROLE_LABEL[user.role]}</Tag>
            <Tag tone={statusTone(user.status)}>{user.status}</Tag>
          </div>
          <div className="text-xs font-mono text-gray-500 mt-0.5">{user.id}</div>

          <Section title="Details">
            <Info label="Email">{user.email}</Info>
            <Info label="Title">{user.title}</Info>
            <Info label="Department">{user.dept}</Info>
            {user.facilityId && <Info label="Facility">{facilityById(user.facilityId).name}</Info>}
            <div className="col-span-2">
              <FieldLabel>Pages they can open{user.accessOverride ? " (customised)" : ""}</FieldLabel>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {user.screens.length === 0 ? (
                  <span className="text-sm text-gray-500">None assigned.</span>
                ) : (
                  user.screens.map((s) => (
                    <Tag key={s} tone="neutral">
                      {pageLabel(s)}
                    </Tag>
                  ))
                )}
              </div>
            </div>
          </Section>

          {/* Performance: for anyone who reviews (every medical officer, and anyone who has decided something). */}
          {kpi.data &&
            (role === "medical-officer" ||
              kpi.data.codes.decided + kpi.data.codes.underReview + kpi.data.claims.decided + kpi.data.claims.underReview > 0) && (
              <>
                <div className="mt-4 mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#5d7416] pb-1 border-b border-black/10">
                  Performance
                </div>
                <KpiPanel kpis={kpi.data} />
              </>
            )}

          <div className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-[#5d7416] pb-1 border-b border-black/10">
            Approved and rejected codes
          </div>
          {codes.isLoading && <p className="text-sm text-gray-500 py-4">Loading…</p>}
          {codes.error && <p className="text-sm text-[#EC3338] py-4">{errorMessage(codes.error)}</p>}
          {data && !showDecided && !showRequested && (
            <p className="text-sm text-gray-500 py-4">No pre authorisation code requests are tied to this person.</p>
          )}
          {showDecided && data && (
            <CodesBlock
              title="Codes decided"
              subtitle={`Requests ${user.name} approved or rejected`}
              group={data.decided}
              emptyText="They haven't approved or rejected any codes yet."
            />
          )}
          {showRequested && data && (
            <CodesBlock
              title="Codes requested"
              subtitle={`Requests ${user.name} recorded, and how they were decided`}
              group={data.requested}
              emptyText="None of the requests they recorded has been approved or rejected yet."
            />
          )}

          <CloseRow onClose={onClose} />
        </>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// A facility: its details, the share of its code requests that were approved or
// rejected, and the decided codes themselves.
// ---------------------------------------------------------------------------

export function FacilityInfoModal({ facility, onClose }: { facility: Facility | null; onClose: () => void }) {
  const codes = useFacilityCodes(facility?.id ?? null);
  const [view, setView] = useState<"requested" | "received">("requested");
  const data = codes.data;

  return (
    <Modal open={!!facility} onClose={onClose} width="900px">
      {facility && (
        <>
          <div className="flex items-center gap-2 flex-wrap pr-2">
            <h2 className="text-xl text-[#2E324D] m-0">{facility.name}</h2>
            <Tag tone="accent-2">{facility.tier}</Tag>
            <Tag tone={statusTone(facility.status)}>{facility.status}</Tag>
          </div>
          <div className="text-xs font-mono text-gray-500 mt-0.5">{facility.code}</div>

          <Section title="Details">
            <Info label="LGA / location">{facility.lga}</Info>
            <Info label="Phone">{facility.phone}</Info>
            {(facility.address || facility.ward) && (
              <div className="col-span-2">
                <Info label="Address">{[facility.address, facility.ward].filter(Boolean).join(", ")}</Info>
              </div>
            )}
            <div className="col-span-2">
              <Info label="Services">{facility.services}</Info>
            </div>
          </Section>

          <div className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-[#5d7416] pb-1 border-b border-black/10">
            Approved and rejected codes
          </div>
          {codes.isLoading && <p className="text-sm text-gray-500 py-4">Loading…</p>}
          {codes.error && <p className="text-sm text-[#EC3338] py-4">{errorMessage(codes.error)}</p>}

          {data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 mt-3">
                <CodeStatsCard
                  title="Requested by this facility"
                  subtitle="Share of its pre authorisation code requests that were approved or rejected"
                  stats={data.requested.stats}
                />
                <CodeStatsCard
                  title="Received by this facility"
                  subtitle="Codes issued for patients it is receiving"
                  stats={data.received.stats}
                />
              </div>

              <div className="mt-3 inline-flex border border-[#2E324D]/20" role="group" aria-label="Which codes">
                {(["requested", "received"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                      view === v ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
                    }`}
                  >
                    {v === "requested" ? "Requested by it" : "Received by it"}{" "}
                    <span className="opacity-70 font-normal">{data[v].items.length}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2">
                <CodesList
                  key={view}
                  group={data[view]}
                  emptyText={
                    view === "requested"
                      ? "None of this facility's requests has been approved or rejected yet."
                      : "No codes have been issued for patients this facility is receiving yet."
                  }
                />
              </div>
            </>
          )}

          <CloseRow onClose={onClose} />
        </>
      )}
    </Modal>
  );
}
