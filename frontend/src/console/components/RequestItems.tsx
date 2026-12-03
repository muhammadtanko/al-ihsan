import { statusTone } from "../data/utils";
import { Tag } from "./blueprint";
import type { RequestItem } from "../types";

// The investigations on a code request, each with its own decision once reviewed.
export function RequestItems({ items }: { items: (RequestItem & { coverage?: { label: string } })[] }) {
  return (
    <ul className="border border-black/10 divide-y divide-black/5">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className={`text-sm break-words ${item.status === "Rejected" ? "text-gray-500 line-through" : "text-[#2E324D]"}`}>
              {item.name}
            </div>
            {item.status === "Rejected" && item.reason && <div className="text-[11px] text-red-700">{item.reason}</div>}
            {item.coverage && item.status === "Pending" && <div className="text-[11px] text-gray-500">{item.coverage.label}</div>}
          </div>
          {item.status !== "Pending" && <Tag tone={statusTone(item.status)}>{item.status}</Tag>}
        </li>
      ))}
    </ul>
  );
}
