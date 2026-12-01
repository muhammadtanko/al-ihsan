import { useConsoleData } from "../data/ConsoleDataContext";
import { statusTone } from "../data/utils";
import { ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";

export default function NotificationsPage() {
  const { templates, deliveries } = useConsoleData();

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
        <h3 className="text-base mt-1 mb-2 text-[#2E324D]">Delivery log</h3>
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
            {deliveries.map((d, i) => (
              <tr key={i}>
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
