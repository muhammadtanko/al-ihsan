import { useState } from "react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { statusTone } from "../data/utils";
import { ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";

export default function NotificationsPage() {
  const { templates, deliveries } = useConsoleData();
  const period = usePeriod();
  const [channel, setChannel] = useState("");
  const [template, setTemplate] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const rows = deliveries.filter(
    (d) =>
      period.includes(d.timeIso) &&
      (!channel || d.ch === channel) &&
      (!template || d.tmpl === template) &&
      (!status || d.status === status) &&
      matches(search, [d.to, d.tmpl]),
  );
  const shownFilters = [period.mode !== "all" && period.label, channel, template, status, search.trim() && `search "${search.trim()}"`]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-4">
      <ModuleHeader
        n="09"
        title="Notifications & Templates"
        description="Reusable templates with merge fields; every message-recipient carries a delivery status so staff see who wasn't reached."
      />

      <Panel className="p-3">
        <h3 className="text-base mt-1 mb-2 text-[#2E324D]">Message templates</h3>
        <Table>
          <thead>
            <tr>
              <Th>Template</Th>
              <Th>Channel</Th>
              <Th>Trigger event</Th>
              <Th>Body (merge fields in braces)</Th>
            </tr>
          </thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.name}>
                <Td className="font-medium">{t.name}</Td>
                <Td>
                  <Tag tone={t.ch === "WhatsApp" ? "accent" : "accent-2"}>{t.ch}</Tag>
                </Td>
                <Td mono>{t.event}</Td>
                <Td className="text-xs text-gray-600 font-mono">{t.body}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <Panel className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="text-base mt-1 mb-0 text-[#2E324D]">Delivery log</h3>
          <ExportButton dataset="deliveries" ids={rows.map((d) => d.id)} filters={shownFilters} label="Export delivery log" />
        </div>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <PeriodFilter period={period} label="Sent in" />
          <FilterSelect label="Channel" all="All channels" value={channel} onChange={setChannel} options={distinct(deliveries.map((d) => d.ch))} className="w-40" />
          <FilterSelect label="Template" all="All templates" value={template} onChange={setTemplate} options={distinct(deliveries.map((d) => d.tmpl))} />
          <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={distinct(deliveries.map((d) => d.status))} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Recipient or template" />
        </div>
        {rows.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No messages match these filters.</p>}
        <Table>
          <thead>
            <tr>
              <Th>Time</Th>
              <Th>Recipient</Th>
              <Th>Channel</Th>
              <Th>Template</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <Td className="text-sm text-gray-600">{d.time}</Td>
                <Td className="font-medium">{d.to}</Td>
                <Td className="text-sm">{d.ch}</Td>
                <Td className="text-sm">{d.tmpl}</Td>
                <Td>
                  <Tag tone={statusTone(d.status)}>{d.status}</Tag>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </div>
  );
}
