import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronRight, Copy, Trash2 } from "lucide-react";
import { useConsoleData, type ClaimView, type RequestView } from "../data/ConsoleDataContext";
import { isReqId, statusTone } from "../data/utils";
import { useToast } from "../components/Toast";
import { Button, FieldLabel, Modal, ModuleHeader, Panel, Table, Tag, Td, Textarea, Th } from "../components/blueprint";
import { RequestDecision, summarise, type Choices } from "../components/RequestDecision";
import { RequestItems } from "../components/RequestItems";
import { ExportButton } from "../components/ExportButton";
import { FilterSelect, matches, PeriodFilter, SearchFilter, usePeriod } from "../components/Filters";
import { SupportingDocuments } from "../components/dialogs";
import { ReconsiderationDecision, type Verdicts } from "../components/ReconsiderationDecision";

type QueueEntry = RequestView | ClaimView;

// ---------------------------------------------------------------------------
// The review window: everything a medical officer needs to decide one item.
// ---------------------------------------------------------------------------

function ReviewModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const {
    requestView,
    claimView,
    startReview,
    approve,
    reject,
    markSent,
    decideReconsideration,
    updateClaimInvestigationAmount,
    removeClaimInvestigation,
  } = useConsoleData();
  const { toast } = useToast();

  // Looked up by id (not from the queue), so after a decision the window stays on
  // the outcome — the code and the response to copy — even though the row has left the table.
  const sel: QueueEntry | null = id ? (isReqId(id) ? requestView(id) : claimView(id)) : null;

  const [rejOpen, setRejOpen] = useState(false);
  const [rej, setRej] = useState("");
  const [busy, setBusy] = useState<"start" | "approve" | "reject" | null>(null);
  const [choices, setChoices] = useState<Choices>({});
  const [verdicts, setVerdicts] = useState<Verdicts>({});

  // Each item opens fresh: no leftover rejection text from the last one.
  useEffect(() => {
    setRejOpen(false);
    setRej("");
    setChoices({});
    setVerdicts({});
  }, [id]);

  const doStart = async () => {
    if (!sel) return;
    setBusy("start");
    const done = await startReview(sel.id);
    setBusy(null);
    if (done) toast("Moved to Under Review.");
  };

  const doApprove = async () => {
    if (!sel) return;
    setBusy("approve");
    const res = await approve(sel.id);
    setBusy(null);
    if (!res) return;
    toast(res.code ? `Approved — code ${res.code} allocated from the sequence.` : "Claim approved — awaiting payment.");
  };

  const doReject = async () => {
    if (!sel) return;
    setBusy("reject");
    const done = await reject(sel.id, rej);
    setBusy(null);
    if (!done) return;
    setRejOpen(false);
    setRej("");
    toast("Rejected — reason recorded and audit-logged.");
  };

  // A code request is decided investigation by investigation: any approval issues a
  // code; rejecting every one rejects the request.
  const deciding = !!sel && sel.isReq && sel.canDecide;
  const tally = sel?.isReq ? summarise(sel.items, choices) : null;

  const submitDecision = async () => {
    if (!sel || !sel.isReq || !tally || tally.undecided > 0) return;
    const reasonFor = (itemId: string) => choices[itemId]?.reason.trim() || undefined;
    if (tally.approved === 0) {
      setBusy("reject");
      const done = await reject(sel.id, "", sel.items.map((i) => ({ id: i.id, reason: reasonFor(i.id) })));
      setBusy(null);
      if (done) toast("Rejected — reasons recorded and audit-logged.");
      return;
    }
    setBusy("approve");
    const res = await approve(
      sel.id,
      sel.items.map((i) => ({ id: i.id, approved: choices[i.id]!.approved!, reason: reasonFor(i.id) })),
    );
    setBusy(null);
    if (res) toast(`Approved ${tally.approved} of ${sel.items.length} — code ${res.code} allocated.`);
  };

  const decisionLabel = !tally
    ? ""
    : tally.undecided > 0
      ? `Decide each investigation (${tally.undecided} left)`
      : tally.rejected === 0
        ? "Approve all — generate code"
        : tally.approved === 0
          ? "Reject request"
          : `Approve ${tally.approved}, reject ${tally.rejected} — generate code`;

  // Investigations a facility sent back: decided one by one, on the same request.
  const waitingItems = sel?.isReq ? sel.items.filter((i) => i.status === "Reconsideration") : [];
  const decidedNow = waitingItems.filter((i) => verdicts[i.id]?.decision);
  const submitReconsideration = async () => {
    if (!sel || decidedNow.length === 0) return;
    setBusy("approve");
    const res = await decideReconsideration(
      sel.id,
      decidedNow.map((i) => ({ id: i.id, decision: verdicts[i.id].decision!, final: verdicts[i.id].decision === "reject" ? verdicts[i.id].final : undefined, comment: verdicts[i.id].comment.trim() || undefined })),
    );
    setBusy(null);
    if (res) toast(`Decided ${decidedNow.length} ${decidedNow.length === 1 ? "investigation" : "investigations"}${res.code ? ` — code ${res.code}` : ""}. The facility needs the updated response.`);
  };

  const doCopy = async () => {
    if (!sel || !sel.isReq || !sel.response) return;
    try {
      await navigator.clipboard.writeText(sel.response);
      toast("Response copied — paste it into the facility WhatsApp thread.");
    } catch {
      toast("Clipboard blocked — select and copy the string manually.");
    }
  };

  return (
    <Modal open={!!sel} onClose={onClose} width="860px">
      {sel && (
        <>
          <div className="flex items-center gap-2 flex-wrap pr-2">
            <Tag tone={sel.isReq ? "accent-2" : "neutral"}>{sel.isReq ? "PRE AUTHORISATION CODE REQUEST" : "CLAIM"}</Tag>
            <h2 className="font-mono text-xl text-[#2E324D] m-0">{sel.id}</h2>
            <Tag tone={sel.tone}>{sel.status}</Tag>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
            <div>
              <FieldLabel>Enrollee</FieldLabel>
              <div className="font-medium">{sel.name}</div>
              <div className="text-xs">{sel.verifyLabel}</div>
            </div>
            <div>
              <FieldLabel>Enrollee number</FieldLabel>
              <div className="font-mono">{sel.kad}</div>
              {sel.isReq && <div className="text-xs text-gray-500">{sel.phone}</div>}
            </div>
            <div>
              <FieldLabel>Plan</FieldLabel>
              <div className="font-medium">{sel.planName}</div>
              <div className="text-xs text-gray-500">{sel.partner}</div>
            </div>
            {sel.isReq && (
              <>
                <div>
                  <FieldLabel>Diagnosis</FieldLabel>
                  <div>{sel.dx}</div>
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel>Clinical investigation</FieldLabel>
                  {sel.clinicalInvestigation ? (
                    <div className="text-sm whitespace-pre-line">{sel.clinicalInvestigation}</div>
                  ) : (
                    <div className="text-sm text-gray-400">None given</div>
                  )}
                </div>
                <div>
                  <FieldLabel>Referring → Receiving</FieldLabel>
                  <div className="text-sm">
                    {sel.refName} → <strong>{sel.recvName}</strong>
                  </div>
                </div>
              </>
            )}
            {sel.isClaim && (
              <>
                <div>
                  <FieldLabel>Service / diagnosis</FieldLabel>
                  <div>{sel.dx}</div>
                </div>
                <div>
                  <FieldLabel>Amount claimed</FieldLabel>
                  <div className="text-xl font-semibold">{sel.amountFmt}</div>
                </div>
                <div>
                  <FieldLabel>Facility · Linked code</FieldLabel>
                  <div className="text-sm">{sel.facName}</div>
                  <div className="font-mono text-xs text-gray-500">{sel.linked}</div>
                </div>
              </>
            )}
          </div>

          {sel.isClaim && sel.investigations && sel.investigations.length > 0 && (
            <div className="mt-4">
              <FieldLabel>Investigations</FieldLabel>
              <div className="border border-black/10 divide-y divide-black/5">
                {sel.investigations.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="flex-1 text-sm">{item.name}</span>
                    <input
                      key={`${item.id}-${item.amount}`}
                      type="text"
                      inputMode="numeric"
                      defaultValue={item.amount}
                      disabled={!(sel.canStart || sel.canDecide)}
                      onBlur={async (e) => {
                        const val = Number(e.target.value.replace(/[^0-9]/g, ""));
                        if (val > 0 && val !== item.amount) {
                          if (await updateClaimInvestigationAmount(sel.id, item.id, val)) toast(`${item.name} updated.`);
                        }
                      }}
                      className="w-28 border border-[#2E324D]/20 px-2 py-1 text-sm text-right outline-none focus:border-[#A8D235] disabled:bg-gray-50 disabled:text-gray-400"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (await removeClaimInvestigation(sel.id, item.id)) toast(`${item.name} cancelled from ${sel.id}.`);
                      }}
                      disabled={!(sel.canStart || sel.canDecide) || sel.investigations!.length <= 1}
                      className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338] disabled:opacity-30 disabled:hover:text-gray-400"
                      aria-label={`Cancel ${item.name}`}
                      title={sel.investigations!.length <= 1 ? "A claim needs at least one investigation" : "Cancel this investigation"}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex justify-between px-1 pt-2 text-sm font-semibold text-[#2E324D]">
                <span>Total</span>
                <span>{sel.amountFmt}</span>
              </div>
            </div>
          )}

          {sel.isClaim && <SupportingDocuments claimId={sel.id} docs={sel.docs} />}

          {sel.isReq && waitingItems.length > 0 && <ReconsiderationDecision items={waitingItems} verdicts={verdicts} onChange={setVerdicts} />}

          {sel.isReq &&
            (deciding ? (
              <RequestDecision items={sel.items} choices={choices} onChange={setChoices} />
            ) : (
              <div className="mt-4">
                <FieldLabel>
                  Investigations / procedures{sel.partial ? ` — ${sel.partial}` : ""}
                </FieldLabel>
                <RequestItems items={sel.items} skipHistory={waitingItems.map((i) => i.id)} />
              </div>
            ))}

          {rejOpen && (
            <div className="mt-3 border border-black/10 p-3">
              <FieldLabel>Rejection reason — returned to the facility with the response</FieldLabel>
              <Textarea
                autoFocus
                value={rej}
                onChange={(e) => setRej(e.target.value)}
                placeholder="e.g. Requested investigation is not covered under this plan…"
              />
              <div className="flex justify-end gap-2 mt-2">
                <button
                  onClick={() => setRejOpen(false)}
                  disabled={busy === "reject"}
                  className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 disabled:opacity-50"
                >
                  Cancel
                </button>
                <Button variant="danger" onClick={doReject} loading={busy === "reject"}>
                  {busy === "reject" ? "Rejecting…" : "Confirm rejection"}
                </Button>
              </div>
            </div>
          )}

          {sel.decided && (
            <div className="mt-3 p-3 border border-black/10">
              <FieldLabel>Decision</FieldLabel>
              <div className="text-sm mt-0.5">
                <strong>{sel.status}</strong> by {sel.reviewedBy} · {sel.reviewedAt}
              </div>
              {sel.status === "Rejected" && <div className="text-sm mt-1">Reason: {sel.reason}</div>}
            </div>
          )}

          {sel.isReq && sel.response && (
            <div className="mt-3 p-3 border border-[#A8D235] bg-[#A8D235]/10">
              <div className="flex justify-between items-center gap-2 flex-wrap">
                <span className="text-[11px] uppercase tracking-wide text-[#5d7416]">
                  Response — copy back to WhatsApp (manual)
                </span>
                <div className="flex gap-2 items-center">
                  <Tag tone={statusTone(sel.sent)}>{sel.sent}</Tag>
                  <button
                    onClick={doCopy}
                    className="inline-flex items-center gap-1 text-xs font-semibold border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-2 py-1 hover:bg-[#2E324D]/15"
                  >
                    <Copy size={12} /> Copy
                  </button>
                  {sel.notSent && (
                    <button
                      onClick={() => void markSent(sel.id)}
                      className="text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 px-2 py-1"
                    >
                      Mark sent
                    </button>
                  )}
                </div>
              </div>
              <div className="font-mono text-[13px] mt-2 text-[#2E324D] whitespace-pre-line">{sel.response}</div>
              <div className="text-[11px] text-gray-500 mt-1.5">
                Components are stored individually and as this rendered string.
              </div>
            </div>
          )}

          <div className="flex gap-6 mt-4 border-t border-black/10 pt-3 flex-wrap">
            {sel.steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 inline-block border"
                  style={{
                    background: s.on ? "#A8D235" : "transparent",
                    borderColor: s.on ? "#A8D235" : "#9ca3af",
                  }}
                />
                <div>
                  <div className="text-xs font-medium">{s.label}</div>
                  <div className="text-[11px] text-gray-500">{s.time}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-gray-500 mt-3">
            Recorded by {sel.isReq ? sel.createdBy : sel.submittedBy} · {sel.isReq ? sel.createdAt : sel.date} — decisions
            are audit-logged .
          </div>

          <div className="flex justify-end items-center gap-2 mt-4 pt-3 border-t border-black/10 flex-wrap">
            <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 mr-auto">
              Close
            </button>
            {sel.canStart && (
              <Button variant="info" onClick={doStart} loading={busy === "start"}>
                {busy === "start" ? "Starting…" : "Start review"}
              </Button>
            )}
            {sel.isReq && waitingItems.length > 0 && (
              <Button variant="primary" onClick={submitReconsideration} loading={busy === "approve"} disabled={decidedNow.length === 0}>
                {decidedNow.length === 0 ? "Decide at least one" : `Record ${decidedNow.length} ${decidedNow.length === 1 ? "decision" : "decisions"}`}
              </Button>
            )}
            {deciding && tally && (
              <Button
                variant={tally.undecided === 0 && tally.approved === 0 ? "danger" : "primary"}
                onClick={submitDecision}
                loading={busy === "approve" || busy === "reject"}
                disabled={tally.undecided > 0}
              >
                {decisionLabel}
              </Button>
            )}
            {sel.isClaim && sel.canDecide && !rejOpen && (
              <>
                <Button variant="danger" onClick={() => setRejOpen(true)} disabled={busy !== null}>
                  Reject…
                </Button>
                <Button variant="primary" onClick={doApprove} loading={busy === "approve"}>
                  {busy === "approve" ? "Approving…" : "Approve claim"}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// The queue: one row per item waiting for a decision. Click a row to review it.
// ---------------------------------------------------------------------------

type Kind = "requests" | "claims";

export default function ReviewQueuePage() {
  const { requests, claims, facilities, requestView, claimView, loading } = useConsoleData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get("select"));
  // Code requests and claims are reviewed separately; a link to one claim opens on the claims.
  const [kind, setKind] = useState<Kind>(() => {
    const id = searchParams.get("select");
    return id && !isReqId(id) ? "claims" : "requests";
  });

  const waiting = useMemo(
    () => ({
      requests: requests
        .map((r) => requestView(r.id)!)
        .filter((r) => r.status === "Pending" || r.status === "Under Review" || r.reconsidering),
      claims: claims
        .filter((c) => c.status === "Submitted" || c.status === "Under Review")
        .map((c) => claimView(c.id)!),
    }),
    [requests, claims, requestView, claimView],
  );
  const period = usePeriod();
  const [facilityId, setFacilityId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  // The filters apply to both tabs, so each tab's count shows what it would list.
  const narrow = (list: QueueEntry[]) =>
    list.filter(
      (q) =>
        period.includes(q.createdIso) &&
        (!facilityId || (q.isReq ? q.refId === facilityId || q.recvId === facilityId : q.facId === facilityId)) &&
        matches(search, [q.id, q.name, q.kad, q.dx, q.isReq ? q.proc : q.facName, q.isReq ? q.clinicalInvestigation : null]),
    );
  const filtered = { requests: narrow(waiting.requests), claims: narrow(waiting.claims) };
  const queueItems: QueueEntry[] = filtered[kind].filter((q) => !status || (q.isReq ? q.queueStatus : q.status) === status);
  const shownFilters = [
    "review queue",
    period.mode !== "all" && period.label,
    facilityId && facilities.find((f) => f.id === facilityId)?.name,
    status,
    search.trim() && `search "${search.trim()}"`,
  ]
    .filter(Boolean)
    .join(", ");

  const open = (id: string) => setSelectedId(id);
  const close = () => {
    setSelectedId(null);
    if (searchParams.has("select")) {
      const next = new URLSearchParams(searchParams);
      next.delete("select");
      setSearchParams(next, { replace: true }); // so a refresh doesn't reopen it
    }
  };

  const TABS: { value: Kind; label: string }[] = [
    { value: "requests", label: "Pre authorisation code requests" },
    { value: "claims", label: "Claims submission" },
  ];

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="03"
        title="Doctor's Review Queue"
        description="Switch between pre authorisation code requests and claims — click an item to review it against the enrollee's plan, then approve or reject."
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div className="inline-flex border border-[#2E324D]/20" role="group" aria-label="Queue">
            {TABS.map((t) => {
              const on = kind === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setKind(t.value);
                    setStatus(""); // the two queues have different statuses
                  }}
                  className={`px-3.5 py-1.5 text-sm font-semibold border-r border-[#2E324D]/20 last:border-r-0 ${
                    on ? "bg-[#2E324D] text-white" : "bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15"
                  }`}
                >
                  {t.label} <span className="opacity-70 font-normal">{filtered[t.value].length}</span>
                </button>
              );
            })}
          </div>
          <span className="flex items-center gap-3">
            <span className="text-[11px] text-gray-500">{queueItems.length} awaiting decision</span>
            <ExportButton dataset={kind} ids={queueItems.map((q) => q.id)} filters={shownFilters} />
          </span>
        </div>

        <div className="flex flex-wrap items-end gap-3 mb-3">
          <PeriodFilter period={period} label="Submitted in" />
          <FilterSelect label="Facility" all="All facilities" value={facilityId} onChange={setFacilityId} options={facilities.map((f) => ({ value: f.id, label: f.name }))} className="w-56" />
          <FilterSelect label="Status" all="Any waiting" value={status} onChange={setStatus} options={kind === "requests" ? ["Pending", "Under Review", "Reconsideration"] : ["Submitted", "Under Review"]} className="w-36" />
          <SearchFilter value={search} onChange={setSearch} placeholder="Ref, name, number, service" />
        </div>

        {queueItems.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            {loading
              ? "Loading the queue…"
              : waiting[kind].length > 0
                ? "Nothing in the queue matches these filters."
              : kind === "requests"
                ? "No pre authorisation code requests awaiting review."
                : "No claims awaiting review."}
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Ref</Th>
                <Th>Enrollee</Th>
                <Th>{kind === "requests" ? "Request" : "Service"}</Th>
                {kind === "claims" && <Th right>Amount</Th>}
                <Th>Submitted</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Review</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {queueItems.map((q) => (
                <tr
                  key={q.id}
                  onClick={() => open(q.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      open(q.id);
                    }
                  }}
                  tabIndex={0}
                  title="Click to review"
                  aria-label={`Review ${q.isReq ? "pre authorisation code request" : "claim"} ${q.id} for ${q.name}`}
                  className="group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none"
                >
                  <Td mono>{q.id}</Td>
                  <Td>
                    <div className="font-medium">{q.name}</div>
                    <div className="text-[11px] text-gray-500 font-mono">
                      {q.kad} {q.verified ? "· verified" : "· unverified"}
                    </div>
                  </Td>
                  <Td className="text-sm max-w-[320px]">
                    <div className="truncate">{q.isReq ? q.proc : q.dx}</div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {q.isReq ? `${q.dx} · ${q.refName === q.recvName ? q.recvName : `${q.refName} → ${q.recvName}`}` : q.facName}
                    </div>
                  </Td>
                  {kind === "claims" && (
                    <Td right className="font-medium whitespace-nowrap">
                      {q.isClaim ? q.amountFmt : null}
                    </Td>
                  )}
                  <Td className="text-xs text-gray-500 whitespace-nowrap">{q.isReq ? q.createdAt : q.date}</Td>
                  <Td>
                    <Tag tone={q.isReq && q.reconsidering ? statusTone("Reconsideration") : q.tone}>{q.isReq ? q.queueStatus : q.status}</Tag>
                    {q.isReq && q.reconsidering && (
                      <div className="text-[11px] text-orange-700 mt-0.5 whitespace-nowrap">
                        {q.items.filter((i) => i.status === "Reconsideration").length} sent back
                      </div>
                    )}
                    {q.isReq && q.items.length > 1 && (
                      <div className="text-[11px] text-gray-500 mt-0.5 whitespace-nowrap">{q.items.length} investigations</div>
                    )}
                  </Td>
                  <Td right>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#5d7416] opacity-60 group-hover:opacity-100 group-focus:opacity-100">
                      Review <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>

      <ReviewModal id={selectedId} onClose={close} />
    </div>
  );
}
