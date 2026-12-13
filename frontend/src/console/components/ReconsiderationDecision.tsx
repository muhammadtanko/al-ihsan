import { Input } from "./blueprint";
import { ItemHistory } from "./RequestItems";
import type { RequestItem } from "../types";

export interface Verdict {
  decision?: "approve" | "reject";
  final: boolean;
  comment: string;
}
export type Verdicts = Record<string, Verdict>;

// The medical officer's decision on each investigation a facility sent back, with the facility's
// extra clinical notes in front of them.
export function ReconsiderationDecision({
  items,
  verdicts,
  onChange,
}: {
  items: RequestItem[]; // the ones waiting for a decision
  verdicts: Verdicts;
  onChange: (next: Verdicts) => void;
}) {
  const set = (id: string, patch: Partial<Verdict>) => onChange({ ...verdicts, [id]: { ...(verdicts[id] ?? { final: false, comment: "" }), ...patch } });

  return (
    <div className="mt-4 border-2 border-orange-300 bg-orange-50/40 p-3">
      <div className="text-[11px] uppercase tracking-wide text-orange-800 font-semibold mb-1.5">
        Sent back for reconsideration — decide each one
      </div>
      <ul className="space-y-2">
        {items.map((item) => {
          const v = verdicts[item.id];
          return (
            <li key={item.id} className={`border bg-white px-3 py-2.5 ${v?.decision === "approve" ? "border-green-400" : v?.decision === "reject" ? "border-red-400" : "border-black/10"}`}>
              <div className="flex items-start gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#2E324D]">
                    {item.name} <span className="text-[10px] font-semibold text-orange-700 bg-orange-100 px-1.5 py-0.5 ml-1">sent back {item.round}×</span>
                  </div>
                  {item.reason && <div className="text-[11px] text-red-700">Last rejection: {item.reason}</div>}
                </div>
                <div className="inline-flex border border-[#2E324D]/20 shrink-0" role="group" aria-label={`Decision on ${item.name}`}>
                  <button
                    type="button"
                    aria-pressed={v?.decision === "approve"}
                    onClick={() => set(item.id, { decision: "approve", final: false })}
                    className={`px-3 py-1.5 text-xs font-semibold border-r border-[#2E324D]/20 ${v?.decision === "approve" ? "bg-[#A8D235] text-[#2E324D]" : "bg-[#A8D235]/10 text-[#2E324D] hover:bg-[#A8D235]/30"}`}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    aria-pressed={v?.decision === "reject"}
                    onClick={() => set(item.id, { decision: "reject" })}
                    className={`px-3 py-1.5 text-xs font-semibold ${v?.decision === "reject" ? "bg-[#EC3338] text-white" : "bg-white text-[#EC3338] hover:bg-red-100"}`}
                  >
                    Reject
                  </button>
                </div>
              </div>
              <ItemHistory item={item} />
              {v?.decision && (
                <Input
                  className="mt-2"
                  value={v.comment}
                  onChange={(e) => set(item.id, { comment: e.target.value })}
                  placeholder={v.decision === "approve" ? "Comment (optional)" : "Reason for rejecting again (optional)"}
                  aria-label={`Comment on ${item.name}`}
                />
              )}
              {v?.decision === "reject" && (
                <label className="flex items-center gap-2 mt-2 text-xs text-gray-700 cursor-pointer">
                  <input type="checkbox" className="accent-[#EC3338]" checked={v.final} onChange={(e) => set(item.id, { final: e.target.checked })} />
                  Mark this rejection as <strong>final</strong> — the facility can&apos;t send it back again
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
