import type { Tone } from "../data/utils";
import { Input, Tag } from "./blueprint";
import type { RequestItem } from "../types";

export interface Choice {
  approved?: boolean; // undefined until the officer decides
  reason: string;
}
export type Choices = Record<string, Choice>;

export function summarise(items: RequestItem[], choices: Choices) {
  const approved = items.filter((i) => choices[i.id]?.approved === true).length;
  const rejected = items.filter((i) => choices[i.id]?.approved === false).length;
  return { approved, rejected, undecided: items.length - approved - rejected };
}

// The medical officer's decision on each requested investigation. Nothing is
// pre-selected: every line has to be decided deliberately.
export function RequestDecision({
  items,
  choices,
  onChange,
}: {
  items: (RequestItem & { coverage: { tone: Tone; label: string } })[];
  choices: Choices;
  onChange: (next: Choices) => void;
}) {
  const set = (id: string, patch: Partial<Choice>) => onChange({ ...choices, [id]: { ...(choices[id] ?? { reason: "" }), ...patch } });
  const setAll = (approved: boolean) =>
    onChange(Object.fromEntries(items.map((i) => [i.id, { reason: choices[i.id]?.reason ?? "", approved }])));
  const counts = summarise(items, choices);

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-1.5">
        <span className="text-[11px] uppercase tracking-wide text-gray-500">
          Decide each investigation — {counts.approved} approve · {counts.rejected} reject · {counts.undecided} to decide
        </span>
        {items.length > 1 && (
          <span className="flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => setAll(true)} className="text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5">
              Approve all
            </button>
            <button type="button" onClick={() => setAll(false)} className="text-[#EC3338] font-semibold bg-red-50 hover:bg-red-100 px-2 py-0.5">
              Reject all
            </button>
          </span>
        )}
      </div>
      <ul className="border border-black/10 divide-y divide-black/5">
        {items.map((item) => {
          const choice = choices[item.id];
          return (
            <li
              key={item.id}
              className={`px-3 py-2.5 ${choice?.approved === true ? "bg-green-50" : choice?.approved === false ? "bg-red-50" : ""}`}
            >
              <div className="flex items-start gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#2E324D] break-words">{item.name}</div>
                  <div className="mt-1">
                    <Tag tone={item.coverage.tone}>{item.coverage.label}</Tag>
                  </div>
                </div>
                <div className="inline-flex border border-[#2E324D]/20 shrink-0" role="group" aria-label={`Decision on ${item.name}`}>
                  <button
                    type="button"
                    aria-pressed={choice?.approved === true}
                    onClick={() => set(item.id, { approved: true })}
                    className={`px-3 py-1.5 text-xs font-semibold border-r border-[#2E324D]/20 ${
                      choice?.approved === true ? "bg-[#A8D235] text-[#2E324D]" : "bg-[#A8D235]/10 text-[#2E324D] hover:bg-[#A8D235]/30"
                    }`}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    aria-pressed={choice?.approved === false}
                    onClick={() => set(item.id, { approved: false })}
                    className={`px-3 py-1.5 text-xs font-semibold ${
                      choice?.approved === false ? "bg-[#EC3338] text-white" : "bg-white text-[#EC3338] hover:bg-red-100"
                    }`}
                  >
                    Reject
                  </button>
                </div>
              </div>
              {choice?.approved === false && (
                <Input
                  className="mt-2"
                  value={choice.reason}
                  onChange={(e) => set(item.id, { reason: e.target.value })}
                  placeholder="Reason for rejecting this one (optional)"
                  aria-label={`Reason for rejecting ${item.name}`}
                />
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-gray-500 mt-1">Coverage checks are an automatic match — you decide.</p>
    </div>
  );
}
