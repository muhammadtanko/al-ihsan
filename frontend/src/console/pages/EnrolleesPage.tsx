import { useMemo, useState } from "react";
import { Eye, Search } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { Input, ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { EnrolleeDetailModal } from "../components/dialogs";
import { statusTone } from "../data/utils";
import type { EnrolleeSource } from "../types";

type Filter = "all" | EnrolleeSource;

function ViewButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E324D] border border-[#2E324D]/20 bg-white px-2.5 py-1.5 hover:bg-black/5 whitespace-nowrap"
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

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollees.filter(
      (e) =>
        (filter === "all" || e.source === filter) &&
        (!q || [e.name, e.kad, e.enrollmentNumber, e.phone, e.email].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [enrollees, filter, search]);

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
                className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${filter === t.value ? "bg-[#2E324D] text-white" : "bg-white text-[#2E324D] hover:bg-black/5"
                  }`}
              >
                {t.label} <span className="opacity-70 font-normal">{counts[t.value]}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, number, phone or email"
              aria-label="Search enrollees"
            />
          </div>
        </div>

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
              {rows.map((e) => (
                <tr key={e.id} onClick={() => setSelected(e.id)} className="cursor-pointer hover:bg-black/[0.03]">
                  <Td>
                    <div className="font-medium">{e.name}</div>
                    {e.email && <div className="text-[11px] text-gray-500">{e.email}</div>}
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
                  <Td className="text-sm whitespace-nowrap">{e.expires}</Td>
                  <Td right>
                    <ViewButton label={`View all details for ${e.name}`} onClick={() => setSelected(e.id)} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <EnrolleeDetailModal enrolleeId={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
