import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { auditQuery, useAuditLog, useAuditOptions, type AuditFilters } from "../data/hooks";
import { actionLabel, actionTone, areaLabel, areaOf } from "../data/audit";
import { ROLE_LABEL } from "../access/usersStore";
import { errorMessage, http } from "../../lib/http";
import { useToast } from "../components/Toast";
import { Input, ModuleHeader, Panel, Select, Table, Tag, Td, Th } from "../components/blueprint";
import type { AuditEntry, ConsoleRole } from "../types";
import { ExportMenu, type ExportFormat } from "../components/ExportMenu";

type Preset = "today" | "7d" | "30d" | "all" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom" },
];

const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// <input type="date"> value (local yyyy-mm-dd) -> local midnight.
const fromDateInput = (value: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const roleLabel = (role: string | null) => (role ? (ROLE_LABEL[role as ConsoleRole] ?? (role === "public" ? "Public" : role)) : null);

function Detail({ entry }: { entry: AuditEntry }) {
  const meta = entry.metadata ? Object.entries(entry.metadata) : [];
  return (
    <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2 text-xs">
      <div>
        <span className="text-gray-500">Exact time:</span> {new Date(entry.at).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium" })}
      </div>
      <div>
        <span className="text-gray-500">Action code:</span> <span className="font-mono">{entry.action}</span>
      </div>
      <div>
        <span className="text-gray-500">Person:</span> {entry.actorName}
        {entry.actorId && <span className="font-mono"> ({entry.actorId})</span>}
        {entry.actorRole && <span> · {roleLabel(entry.actorRole)}</span>}
      </div>
      <div>
        <span className="text-gray-500">IP address:</span> <span className="font-mono">{entry.ip ?? "—"}</span>
      </div>
      {meta.length > 0 && (
        <div className="sm:col-span-2">
          <span className="text-gray-500">Details:</span>{" "}
          {meta.map(([k, v], i) => (
            <span key={k}>
              {i > 0 && " · "}
              {k}: <span className="font-mono">{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AuditPage() {
  const { toast } = useToast();
  const options = useAuditOptions();

  const [preset, setPreset] = useState<Preset>("7d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [actorId, setActorId] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [entityId, setEntityId] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState(""); // the search text once typing pauses
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  // Any change to a filter goes back to the first page.
  useEffect(() => setPage(1), [preset, customFrom, customTo, actorId, entityType, action, entityId, q]);
  useEffect(() => setOpen(null), [page, preset, customFrom, customTo, actorId, entityType, action, entityId, q]);

  const filters = useMemo<AuditFilters>(() => {
    let from: Date | null = null;
    let to: Date | null = null;
    if (preset === "today") from = startOfToday();
    else if (preset === "7d") from = addDays(startOfToday(), -6);
    else if (preset === "30d") from = addDays(startOfToday(), -29);
    else if (preset === "custom") {
      from = fromDateInput(customFrom);
      const end = fromDateInput(customTo);
      to = end ? addDays(end, 1) : null; // the chosen end day is included
    }
    return {
      from: from?.toISOString(),
      to: to?.toISOString(),
      actorId: actorId || undefined,
      entityType: entityType || undefined,
      action: action || undefined,
      entityId: entityId || undefined,
      q: q || undefined,
    };
  }, [preset, customFrom, customTo, actorId, entityType, action, entityId, q]);

  const { data, isLoading, isFetching, error } = useAuditLog(filters, page);

  const actionsForArea = (options.data?.actions ?? []).filter((a) => !entityType || areaOf(a) === entityType);
  const customInvalid = preset === "custom" && !!customFrom && !!customTo && customFrom > customTo;
  const filtered = !!(actorId || entityType || action || entityId || q || preset === "custom" || preset !== "7d");

  const reset = () => {
    setPreset("7d");
    setCustomFrom("");
    setCustomTo("");
    setActorId("");
    setEntityType("");
    setAction("");
    setEntityId("");
    setSearch("");
    setQ("");
  };

  const exportLog = async (format: ExportFormat) => {
    setExporting(true);
    try {
      await http.download(auditQuery(filters, { format }), `audit-log.${format}`);
      toast("Audit log exported — check your downloads.");
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="14"
        title="Audit Log"
        description="A permanent record of what happened in the system and who did it — sign-ins, approvals, payments, access changes and more. Entries can be searched and exported, but never edited or deleted."
        action={
<ExportMenu variant="primary" busy={exporting} disabled={!data || data.total === 0} onExport={(f) => void exportLog(f)} />
        }
      />

      <Panel className="p-3 space-y-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">When</div>
            <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label="Period">
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={preset === p.value}
                  onClick={() => setPreset(p.value)}
                  className={`px-3 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                    preset === p.value ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {preset === "custom" && (
            <div className="flex items-end gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">From</div>
                <Input type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} aria-label="From date" />
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">To</div>
                <Input type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} aria-label="To date" />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Who</div>
            <Select value={actorId} onChange={(e) => setActorId(e.target.value)} aria-label="Person">
              <option value="">Everyone</option>
              {(options.data?.actors ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Area</div>
            <Select
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setAction("");
              }}
              aria-label="Area"
            >
              <option value="">All areas</option>
              {(options.data?.entityTypes ?? []).map((t) => (
                <option key={t} value={t}>
                  {areaLabel(t)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Action</div>
            <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">
              <option value="">All actions</option>
              {actionsForArea.map((a) => (
                <option key={a} value={a}>
                  {entityType ? actionLabel(a) : `${areaLabel(areaOf(a))} — ${actionLabel(a)}`}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Search</div>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <Input
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Details, record or person"
                aria-label="Search the audit log"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-h-[28px]">
          {entityId && (
            <span className="inline-flex items-center gap-1 bg-[#A8D235]/20 text-[#2E324D] text-xs font-semibold px-2 py-1">
              Record: <span className="font-mono">{entityId}</span>
              <button type="button" onClick={() => setEntityId("")} aria-label="Clear record filter" className="bg-white/60 hover:bg-red-100 hover:text-[#EC3338] p-0.5">
                <X size={13} />
              </button>
            </span>
          )}
          {customInvalid && <span className="text-xs text-[#EC3338]">The “from” date is after the “to” date.</span>}
          <span className="text-xs text-gray-500">
            {data ? `${data.total.toLocaleString()} ${data.total === 1 ? "entry" : "entries"}` : ""}
            {isFetching && data ? " · updating…" : ""}
          </span>
          {filtered && (
            <button type="button" onClick={reset} className="ml-auto text-sm font-semibold text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5">
              Clear filters
            </button>
          )}
        </div>
      </Panel>

      <Panel className="p-3">
        {error && !data ? (
          <div className="py-10 text-center text-sm text-[#EC3338]">{errorMessage(error)}</div>
        ) : isLoading ? (
          <div className="py-10 text-center text-sm text-gray-500">Loading the audit log…</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            No entries match these filters{filtered ? " — try widening the dates or clearing a filter." : "."}
          </div>
        ) : (
          <div className={isFetching ? "opacity-70 transition-opacity" : "transition-opacity"}>
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Who</Th>
                  <Th>Action</Th>
                  <Th>Details</Th>
                  <Th>Record</Th>
                  <Th>
                    <span className="sr-only">Expand</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const expanded = open === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr
                        onClick={() => setOpen(expanded ? null : r.id)}
                        className="cursor-pointer hover:bg-black/[0.03] align-top"
                        aria-expanded={expanded}
                      >
                        <Td className="text-xs whitespace-nowrap text-gray-600">{when(r.at)}</Td>
                        <Td>
                          <div className="font-medium text-sm">{r.actorName}</div>
                          {r.actorRole && <div className="text-[11px] text-gray-500">{roleLabel(r.actorRole)}</div>}
                        </Td>
                        <Td>
                          <Tag tone={actionTone(r.action)}>{actionLabel(r.action)}</Tag>
                          <div className="text-[10px] text-gray-400 mt-0.5">{areaLabel(r.entityType)}</div>
                        </Td>
                        <Td className="text-sm max-w-[420px]">{r.summary}</Td>
                        <Td>
                          {r.entityId ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEntityId(r.entityId!);
                              }}
                              title={`Show everything that happened to ${r.entityId}`}
                              className="font-mono text-xs text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5"
                            >
                              {r.entityId}
                            </button>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </Td>
                        <Td right>
                          <ChevronDown size={14} className={`text-gray-400 transition-transform ${expanded ? "rotate-180" : ""}`} />
                        </Td>
                      </tr>
                      {expanded && (
                        <tr className="bg-gray-50">
                          <td colSpan={6} className="px-3 py-2.5">
                            <Detail entry={r} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </Table>

            {data && data.pages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-3 mt-1 border-t border-black/10">
                <span className="text-xs text-gray-500">
                  Showing {(data.page - 1) * data.pageSize + 1}–{(data.page - 1) * data.pageSize + rows.length} of {data.total.toLocaleString()}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-1.5 border border-[#2E324D]/20 bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 disabled:opacity-40 disabled:hover:bg-[#2E324D]/[0.07]"
                  >
                    <ChevronLeft size={15} /> Newer
                  </button>
                  <span className="text-xs text-gray-600 px-2">
                    Page {data.page} of {data.pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
                    disabled={page >= data.pages}
                    className="inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-1.5 border border-[#2E324D]/20 bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 disabled:opacity-40 disabled:hover:bg-[#2E324D]/[0.07]"
                  >
                    Older <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
