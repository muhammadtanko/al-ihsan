import { fmtWhen, statusTone } from "../data/utils";
import { Tag } from "./blueprint";
import type { RequestItem } from "../types";

// The history of one investigation that was sent back: the facility's extra clinical notes and each decision.
export function ItemHistory({ item }: { item: RequestItem }) {
  if (item.notes.length === 0) return null;
  return (
    <ol className="mt-1.5 space-y-1 border-l-2 border-[#2E324D]/15 pl-2.5">
      {item.notes.map((n) => (
        <li key={n.id} className="text-[11px]">
          <span className={`font-semibold ${n.kind === "Facility notes" ? "text-[#2E324D]" : "text-[#5d7416]"}`}>
            {n.kind === "Facility notes" ? "Facility's clinical notes" : "Reconsideration"}
          </span>
          <span className="text-gray-400">
            {" "}
            · {n.by} · {fmtWhen(n.at)}
          </span>
          <div className="text-gray-700 whitespace-pre-line">{n.text}</div>
        </li>
      ))}
    </ol>
  );
}

// The investigations on a code request, each with its own decision once reviewed.
export function RequestItems({ items, skipHistory = [] }: { items: (RequestItem & { coverage?: { label: string } })[]; skipHistory?: string[] }) {
  return (
    <ul className="border border-black/10 divide-y divide-black/5">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className={`text-sm break-words ${item.status === "Rejected" ? "text-gray-500 line-through" : "text-[#2E324D]"}`}>
              {item.name}
              {item.round > 0 && (
                <span className="ml-2 no-underline inline-block text-[10px] font-semibold text-orange-700 bg-orange-100 px-1.5 py-0.5 align-middle">
                  sent back {item.round}×
                </span>
              )}
              {item.final && (
                <span className="ml-1 inline-block text-[10px] font-semibold text-red-700 bg-red-100 px-1.5 py-0.5 align-middle">final</span>
              )}
            </div>
            {item.status === "Rejected" && item.reason && <div className="text-[11px] text-red-700">{item.reason}</div>}
            {item.coverage && item.status === "Pending" && <div className="text-[11px] text-gray-500">{item.coverage.label}</div>}
            {!skipHistory.includes(item.id) && <ItemHistory item={item} />}
          </div>
          {item.status !== "Pending" && <Tag tone={statusTone(item.status)}>{item.status}</Tag>}
        </li>
      ))}
    </ul>
  );
}
