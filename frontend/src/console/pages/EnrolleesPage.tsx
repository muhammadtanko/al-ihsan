import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { EnrolleeDetailModal } from "../components/dialogs";
import { EnrolleePhoto } from "../components/EnrolleePhoto";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import { daysToExpirySoon, EXPIRY_ALERT_MONTHS, expiresIn, statusTone } from "../data/utils";
import type { EnrolleeSource } from "../types";

type Filter = "all" | EnrolleeSource;

// A red box around the whole row of anyone whose policy is about to run out.
const EXPIRING_ROW =
  "[&>td]:border-y-2 [&>td]:border-[#EC3338] [&>td:first-child]:border-l-2 [&>td:last-child]:border-r-2";

function ViewButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E324D] border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-2.5 py-1.5 hover:bg-[#2E324D]/15 whitespace-nowrap"
    >
      <Eye size={13} /> View
    </button>
  );
}

export default function EnrolleesPage() {
  const { enrollees, loading } = useConsoleData();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(
    () => ({
      all: enrollees.length,
      Website: enrollees.filter((e) => e.source === "Website").length,
      KADCHMA: enrollees.filter((e) => e.source === "KADCHMA").length,
    }),
    [enrollees],
  );

  const period = usePeriod();
  const [status, setStatus] = useState("");
  const [planName, setPlanName] = useState("");
  const [facilityName, setFacilityName] = useState("");
  const [expiry, setExpiry] = useState("");

  const expiringSoon = useMemo(() => enrollees.filter((e) => daysToExpirySoon(e.expiresAt) !== null).length, [enrollees]);

  const rows = enrollees.filter(
    (e) =>
      (filter === "all" || e.source === filter) &&
      period.includes(e.enrolledAt) &&
      (!status || e.status === status) &&
      (!planName || e.planName === planName) &&
      (!facilityName || e.facilityName === facilityName) &&
      (!expiry || daysToExpirySoon(e.expiresAt) !== null) &&
      matches(search, [e.name, e.kad, e.enrollmentNumber, e.phone, e.email, e.nin]),
  );
  const shownFilters = [
    filter !== "all" && filter,
    period.mode !== "all" && `enrolled ${period.label}`,
    status,
    planName,
    facilityName,
    expiry && "expiring within 2 months",
    search.trim() && `search "${search.trim()}"`,
  ]
    .filter(Boolean)
    .join(", ");

  const tabs: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "Website", label: "Website" },
    { value: "KADCHMA", label: "KADCHMA" },
  ];

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="05"
        title="Enrollees"
        description="Everyone enrolled, in one list. The Source column says where each person came from: the website's Enroll Now button, or the KADCHMA register (numbers administered externally, captured as entered)."
        action={<ExportButton dataset="enrollees" ids={rows.map((e) => e.id)} filters={shownFilters} />}
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
          <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label="Source">
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={filter === t.value}
                onClick={() => setFilter(t.value)}
                className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${filter === t.value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
                  }`}
              >
                {t.label} <span className="opacity-70 font-normal">{counts[t.value]}</span>
              </button>
            ))}
          </div>
          <span className="text-[11px] text-gray-500">
            Showing {rows.length} of {enrollees.length}
          </span>
        </div>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <PeriodFilter period={period} label="Enrolled in" />
          <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={["Active", "Expiring", "Expired", "Pending Payment"]} className="w-40" />
          <FilterSelect label="Plan" all="All plans" value={planName} onChange={setPlanName} options={distinct(enrollees.map((e) => e.planName))} />
          <FilterSelect label="Primary facility" all="All facilities" value={facilityName} onChange={setFacilityName} options={distinct(enrollees.map((e) => e.facilityName))} className="w-56" />
          <FilterSelect label="Expiry" all="Any" value={expiry} onChange={setExpiry} options={[{ value: "soon", label: "Within 2 months" }]} className="w-40" />
          <SearchFilter value={search} onChange={setSearch} placeholder="Name, number, phone, NIN or email" />
        </div>

        {expiringSoon > 0 && (
          <p className="flex items-center gap-2 text-xs text-gray-600 mb-2">
            <span className="inline-block w-3.5 h-3.5 border-2 border-[#EC3338]" aria-hidden />
            Red border: policy expires in less than {EXPIRY_ALERT_MONTHS} months ({expiringSoon}{" "}
            {expiringSoon === 1 ? "enrollee" : "enrollees"})
          </p>
        )}

        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {loading
              ? "Loading enrollees…"
              : enrollees.length === 0
                ? "No one has enrolled yet."
                : "No enrollees match this filter."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Enrollee</Th>
                <Th>Source</Th>
                <Th>Enrollee number</Th>
                <Th>Phone</Th>
                <Th>Plan</Th>
                <Th>Status</Th>
                <Th>Expires</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const days = daysToExpirySoon(e.expiresAt);
                return (
                  <tr
                    key={e.id}
                    onClick={() => setSelected(e.id)}
                    className={`cursor-pointer hover:bg-black/[0.03] ${days !== null ? EXPIRING_ROW : ""}`}
                  >
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <EnrolleePhoto id={e.id} name={e.name} hasPhoto={e.hasPhoto} />
                        <div>
                          <div className="font-medium">{e.name}</div>
                          {e.email && <div className="text-[11px] text-gray-500">{e.email}</div>}
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Tag tone={e.source === "Website" ? "accent" : "outline"}>{e.source}</Tag>
                    </Td>
                    <Td mono>
                      {e.kad}
                      {e.enrollmentNumber && <div className="text-[10px] text-gray-400">{e.enrollmentNumber}</div>}
                    </Td>
                    <Td className="text-sm">{e.phone}</Td>
                    <Td className="text-sm">
                      {e.planName}
                      <div className="text-[11px] text-gray-500">{e.planPartner}</div>
                    </Td>
                    <Td>
                      <Tag tone={statusTone(e.status)}>{e.status}</Tag>
                    </Td>
                    <Td className="text-sm whitespace-nowrap">
                      {e.expires}
                      {days !== null && <div className="text-[11px] font-semibold text-[#EC3338]">{expiresIn(days)}</div>}
                    </Td>
                    <Td right>
                      <ViewButton label={`View all details for ${e.name}`} onClick={() => setSelected(e.id)} />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Panel>

      <EnrolleeDetailModal enrolleeId={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
