import { useEffect, useState } from "react";
import { Copy, Download, Trash2 } from "lucide-react";
import { errorMessage, http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "./Toast";
import { ProofPicker } from "./ProofPicker";
import { daysToExpirySoon, expiresIn, fmtDay, fmtN, statusTone } from "../data/utils";
import type { ClaimDocument } from "../types";
import { Button, DialogActions, DialogTitle, FieldLabel, Modal, Panel, Tag } from "./blueprint";
import { EnrolleePhoto } from "./EnrolleePhoto";
import { RequestItems } from "./RequestItems";
import { ReconsiderDialog } from "./ReconsiderDialog";

async function copyText(text: string, toast: (msg: string) => void) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Response copied — paste it into the facility WhatsApp thread.");
  } catch {
    toast("Clipboard blocked — select and copy the string manually.");
  }
}

export function RequestDetailModal({
  requestId,
  onClose,
  onOpenInQueue,
  canReview,
}: {
  requestId: string | null;
  onClose: () => void;
  onOpenInQueue?: (id: string) => void;
  canReview: boolean;
}) {
  const { requestView, markSent } = useConsoleData();
  const { user } = useConsoleAuth();
  const [reconsidering, setReconsidering] = useState(false);
  const { toast } = useToast();
  const rd = requestId ? requestView(requestId) : null;

  return (
    <Modal open={!!rd} onClose={onClose} width="680px">
      {rd && (
        <>
          <div className="flex items-center gap-2 mb-3">
            <DialogTitle>
              <span className="font-mono">{rd.id}</span>
            </DialogTitle>
            <span className="mt-[-8px]">
              <Tag tone={rd.tone}>{rd.status}</Tag>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <FieldLabel>Enrollee</FieldLabel>
              <div className="font-medium">{rd.name}</div>
              <div className="text-xs font-mono">{rd.kad}</div>
              <div className="text-xs text-gray-500">{rd.verifyLabel}</div>
            </div>
            <div>
              <FieldLabel>Plan</FieldLabel>
              <div className="font-medium">{rd.planName}</div>
              <div className="text-xs text-gray-500">{rd.partner}</div>
            </div>
            <div className="col-span-2">
              <FieldLabel>Diagnosis</FieldLabel>
              <div>{rd.dx}</div>
            </div>
            <div className="col-span-2">
              <FieldLabel>Clinical investigation</FieldLabel>
              {rd.clinicalInvestigation ? (
                <div className="whitespace-pre-line">{rd.clinicalInvestigation}</div>
              ) : (
                <div className="text-gray-400">None given</div>
              )}
            </div>
            <div className="col-span-2">
              <FieldLabel>Investigations / procedures{rd.partial ? ` — ${rd.partial}` : ""}</FieldLabel>
              <RequestItems items={rd.items} />
              {rd.reconsidering && (
                <p className="text-[11px] text-orange-800 mt-1.5">Sent back for reconsideration. A medical officer will look at it again.</p>
              )}
              {rd.canAskReconsideration && (
                <button
                  type="button"
                  onClick={() => setReconsidering(true)}
                  className="mt-2 text-xs font-semibold text-[#5d7416] border border-[#A8D235] bg-[#A8D235]/10 hover:bg-[#A8D235]/25 px-3 py-1.5"
                >
                  Not satisfied with a rejection? Add clinical notes and ask for reconsideration
                </button>
              )}
            </div>
            <div className="col-span-2">
              <FieldLabel>Route</FieldLabel>
              <div>
                {rd.refName} → <strong>{rd.recvName}</strong>
              </div>
            </div>
          </div>

          {rd.status === "Rejected" && (
            <div className="border border-[#2E324D]/15 px-3 py-2 text-sm mt-3">
              <strong>Rejected</strong> — {rd.reason}
            </div>
          )}

          {rd.response && (
            <div className="border border-[#A8D235] bg-[#A8D235]/10 p-3 mt-3">
              <div className="flex justify-between items-center">
                <span className="text-[11px] uppercase tracking-wide text-[#5d7416]">
                  WhatsApp response
                </span>
                <div className="flex items-center gap-2">
                  <Tag tone={statusTone(rd.sent)}>{rd.sent}</Tag>
                  <button
                    onClick={() => copyText(rd.response!, toast)}
                    className="inline-flex items-center gap-1 text-xs font-semibold border border-[#2E324D]/20 bg-[#2E324D]/[0.07] px-2 py-1 hover:bg-[#2E324D]/15"
                  >
                    <Copy size={12} /> Copy
                  </button>
                  {rd.notSent && user?.role !== "facility" && (
                    <button
                      onClick={() => void markSent(rd.id)}
                      className="text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 px-2 py-1"
                    >
                      Mark sent
                    </button>
                  )}
                </div>
              </div>
              <div className="font-mono text-[13px] mt-2 text-[#2E324D] whitespace-pre-line">{rd.response}</div>
            </div>
          )}

          <div className="text-[11px] text-gray-500 mt-3">
            Recorded by {rd.createdBy} · {rd.createdAt}
            {rd.decided && (
              <span>
                {" "}
                — reviewed by {rd.reviewedBy} · {rd.reviewedAt}
              </span>
            )}
          </div>

          {reconsidering && <ReconsiderDialog requestId={rd.id} items={rd.items} onClose={() => setReconsidering(false)} />}
          <DialogActions>
            <button onClick={onClose} className="text-sm font-semibold text-[#5d7416] bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-3 py-2">
              Close
            </button>
            {canReview && (rd.status === "Pending" || rd.status === "Under Review" || rd.reconsidering) && onOpenInQueue && (
              <button
                onClick={() => onOpenInQueue(rd.id)}
                className="relative bg-blue-600 text-white border border-blue-600 px-3.5 py-2 text-sm font-semibold hover:bg-blue-700"
              >
                Open in review queue
              </button>
            )}
          </DialogActions>
        </>
      )}
    </Modal>
  );
}

// The documents a facility sent with a claim — shown wherever a claim is looked at or decided.
export function SupportingDocuments({ claimId, docs }: { claimId: string; docs: ClaimDocument[] }) {
  const supporting = docs.filter((d) => d.kind !== "payment-proof");
  return (
    <div className="mt-4">
      <FieldLabel>Supporting documents</FieldLabel>
      {supporting.length === 0 && <p className="text-xs text-gray-400 py-1">No documents attached.</p>}
      {supporting.map((d) => (
        <DocRow key={d.id} claimId={claimId} doc={d} />
      ))}
    </div>
  );
}

// One stored document: click to download (documents are private, so the request carries the sign-in token).
function DocRow({
  claimId,
  doc,
  onRemove,
}: {
  claimId: string;
  doc: ClaimDocument;
  onRemove?: () => void;
}) {
  const { toast } = useToast();
  return (
    <div className="flex items-center gap-3 py-1.5 border-t border-black/5 text-sm">
      <div className="flex-1 min-w-0">
        {doc.downloadable ? (
          <button
            type="button"
            onClick={() =>
              http.download(`/claim/${claimId}/document/${doc.id}`, doc.file).catch((err) => toast(errorMessage(err)))
            }
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5 text-left max-w-full"
          >
            <Download size={12} className="shrink-0" /> <span className="truncate">{doc.file}</span>
          </button>
        ) : (
          <span className="font-mono text-xs">{doc.file}</span>
        )}
        {doc.kind === "payment-proof" && (
          <div className="text-[11px] text-gray-500">
            Attached by {doc.uploadedBy ?? "—"} · {fmtDay(doc.uploadedAt)}
          </div>
        )}
      </div>
      <span className="text-xs text-gray-500 shrink-0">{doc.size}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="p-1 text-gray-500 bg-gray-100 hover:bg-red-100 hover:text-[#EC3338] shrink-0"
          aria-label={`Remove ${doc.file}`}
          title="Remove this proof"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}

export function ClaimDetailModal({
  claimId,
  onClose,
  onOpenInQueue,
  canReview,
  canPay,
  onPaid,
}: {
  claimId: string | null;
  onClose: () => void;
  onOpenInQueue?: (id: string) => void;
  canReview: boolean;
  canPay: boolean;
  onPaid?: () => void;
}) {
  const { claimView, markClaimPaid, attachPaymentProof, removePaymentProof } = useConsoleData();
  const { toast } = useToast();
  const cd = claimId ? claimView(claimId) : null;
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  // Files picked for one claim never carry over to another.
  useEffect(() => setProofFiles([]), [claimId]);

  const proofs = cd?.docs.filter((d) => d.kind === "payment-proof") ?? [];

  return (
    <Modal open={!!cd} onClose={onClose} width="760px">
      {cd && (
        <>
          <div className="flex items-center gap-2 flex-wrap pr-2">
            <Tag tone="neutral">CLAIM</Tag>
            <h2 className="font-mono text-xl text-[#2E324D] m-0">{cd.id}</h2>
            <Tag tone={cd.tone}>{cd.status}</Tag>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 text-sm">
            <div>
              <FieldLabel>Enrollee</FieldLabel>
              <div className="font-medium">{cd.name}</div>
              <div className="text-xs">{cd.verifyLabel}</div>
            </div>
            <div>
              <FieldLabel>Enrollee number</FieldLabel>
              <div className="font-mono">{cd.kad}</div>
            </div>
            <div>
              <FieldLabel>Plan</FieldLabel>
              <div className="font-medium">{cd.planName}</div>
              <div className="text-xs text-gray-500">{cd.partner}</div>
            </div>
            <div>
              <FieldLabel>Facility</FieldLabel>
              <div>{cd.facName}</div>
            </div>
            <div>
              <FieldLabel>Amount claimed</FieldLabel>
              <div className="text-xl font-semibold">{cd.amountFmt}</div>
            </div>
            <div>
              <FieldLabel>Linked pre authorisation code request</FieldLabel>
              <div className="font-mono">{cd.linked}</div>
            </div>
            <div className="sm:col-span-3">
              <FieldLabel>Service / diagnosis</FieldLabel>
              <div>{cd.dx}</div>
            </div>
          </div>

          {cd.investigations && cd.investigations.length > 0 && (
            <div className="mt-4">
              <FieldLabel>Investigations</FieldLabel>
              <div className="border border-black/10 divide-y divide-black/5">
                {cd.investigations.map((item) => (
                  <div key={item.id} className="flex justify-between px-3 py-1.5 text-sm">
                    <span>{item.name}</span>
                    <span className="font-medium">{fmtN(item.amount)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between px-1 pt-2 text-sm font-semibold text-[#2E324D]">
                <span>Total</span>
                <span>{cd.amountFmt}</span>
              </div>
            </div>
          )}

          <SupportingDocuments claimId={cd.id} docs={cd.docs} />

          {(cd.status === "Paid" || (canPay && cd.status === "Approved")) && (
            <div className="mt-4 border border-teal-300 bg-teal-50/50 p-3">
              <FieldLabel>Proof of payment</FieldLabel>
              {proofs.map((d) => (
                <DocRow
                  key={d.id}
                  claimId={cd.id}
                  doc={d}
                  onRemove={
                    canPay
                      ? async () => {
                          if (await removePaymentProof(cd.id, d.id)) toast(`${d.file} removed.`);
                        }
                      : undefined
                  }
                />
              ))}
              {cd.status === "Paid" && proofs.length === 0 && (
                <p className="text-xs text-gray-500 py-1">No proof of payment attached.</p>
              )}

              {canPay && (
                <div className="mt-2">
                  <p className="text-[11px] text-gray-500 mb-1.5">
                    {cd.status === "Approved"
                      ? "Optional — attach the bank receipt or transfer confirmation with the payment."
                      : "Attach the bank receipt or transfer confirmation that shows the facility was paid."}
                  </p>
                  <ProofPicker files={proofFiles} onChange={setProofFiles} disabled={busy} />
                  {cd.status === "Paid" && proofFiles.length > 0 && (
                    <Button
                      variant="teal"
                      className="mt-2"
                      loading={busy}
                      onClick={async () => {
                        setBusy(true);
                        const done = await attachPaymentProof(cd.id, proofFiles);
                        setBusy(false);
                        if (!done) return;
                        toast(`${proofFiles.length === 1 ? "Proof" : "Proofs"} of payment attached to ${cd.id}.`);
                        setProofFiles([]);
                      }}
                    >
                      {busy ? "Uploading…" : `Attach ${proofFiles.length === 1 ? "file" : `${proofFiles.length} files`}`}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {cd.decided && (
            <div
              className={`mt-4 p-3 border ${
                cd.status === "Rejected" ? "border-red-300 bg-red-50" : "border-black/10"
              }`}
            >
              <FieldLabel>Decision</FieldLabel>
              <div className="text-sm mt-0.5">
                <strong>{cd.status === "Paid" ? "Approved" : cd.status}</strong> by {cd.reviewedBy ?? "—"} · {cd.reviewedAt ?? "—"}
              </div>
              {cd.status === "Rejected" && <div className="text-sm mt-1 text-red-700">Reason: {cd.reason}</div>}
            </div>
          )}

          <div className="flex gap-6 mt-4 border-t border-black/10 pt-3 flex-wrap">
            {cd.steps.map((st, i) => (
              <div key={i} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 inline-block border"
                  style={{
                    background: st.on ? (cd.status === "Rejected" && st.label === "Rejected" ? "#EC3338" : "#A8D235") : "transparent",
                    borderColor: st.on ? (cd.status === "Rejected" && st.label === "Rejected" ? "#EC3338" : "#A8D235") : "#9ca3af",
                  }}
                />
                <div>
                  <div className="text-xs font-medium">{st.label}</div>
                  <div className="text-[11px] text-gray-500">{st.time}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-gray-500 mt-3">
            Submitted by {cd.submittedBy} · {cd.date}
          </div>

          <div className="flex justify-end items-center gap-2 mt-4 pt-3 border-t border-black/10 flex-wrap">
            <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2 mr-auto">
              Close
            </button>
            {canReview && (cd.status === "Submitted" || cd.status === "Under Review") && onOpenInQueue && (
              <Button variant="info" onClick={() => onOpenInQueue(cd.id)}>
                Open in review queue
              </Button>
            )}
            {canPay && cd.status === "Approved" && (
              <Button
                variant="teal"
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  const done = await markClaimPaid(cd.id, proofFiles);
                  setBusy(false);
                  if (!done) return;
                  toast(
                    proofFiles.length
                      ? "Claim paid — transaction recorded and proof of payment attached."
                      : "Claim paid — facility payment transaction recorded.",
                  );
                  setProofFiles([]);
                  onPaid?.();
                  onClose();
                }}
              >
                {busy ? "Recording…" : "Mark paid — record transaction"}
              </Button>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

export function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="text-sm break-words">{children || "—"}</div>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7416] pb-1 mb-2 border-b border-black/10">
        {title}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</div>
    </div>
  );
}

// Everything on file for an enrollee. Website sign-ups have the whole enrollment
// form; KADCHMA entries only a few details, so sections appear only when there is data.
export function EnrolleeDetailModal({ enrolleeId, onClose }: { enrolleeId: string | null; onClose: () => void }) {
  const { enrolleeView } = useConsoleData();
  const e = enrolleeId ? enrolleeView(enrolleeId) : null;
  const states: string[] = ["Pending Payment", "Active", "Expiring", "Expired"];
  const web = e?.source === "Website";
  const daysLeft = daysToExpirySoon(e?.expiresAt);

  return (
    <Modal open={!!e} onClose={onClose} width="680px">
      {e && (
        <>
          <div className="flex items-start gap-4">
            <EnrolleePhoto id={e.id} name={e.name} hasPhoto={e.hasPhoto} openable className="w-24 h-24 text-2xl !rounded-lg" />
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <DialogTitle>{e.name}</DialogTitle>
                <span className="mt-[-8px] flex gap-1.5">
                  <Tag tone={e.tone}>{e.status}</Tag>
                  <Tag tone="outline">{web ? "Website" : "KADCHMA"}</Tag>
                </span>
              </div>
              <div className="text-xs font-mono text-gray-500 mb-1">
                Enrollee number {e.kad}
                {e.enrollmentNumber && <> · Enrollment {e.enrollmentNumber}</>}
              </div>
              {web && !e.hasPhoto && <div className="text-xs text-gray-400">No photo was uploaded.</div>}
            </div>
          </div>

          {daysLeft !== null && (
            <div className="mt-3 border-2 border-[#EC3338] bg-red-50 px-3 py-2 text-sm text-[#EC3338]">
              <strong>{expiresIn(daysLeft)}</strong> — on {e.expires}.
            </div>
          )}

          {(e.dateOfBirth || e.gender || e.maritalStatus || e.nin) && (
            <Section title="Personal">
              <Info label="Date of birth">{e.dateOfBirth ? fmtDay(e.dateOfBirth) : null}</Info>
              <Info label="Gender">{e.gender}</Info>
              <Info label="Marital status">{e.maritalStatus}</Info>
              {web && (
                <Info label="NIN">{e.nin ? <span className="font-mono">{e.nin}</span> : <span className="text-gray-400">Not provided</span>}</Info>
              )}
            </Section>
          )}

          <Section title="Contact">
            <Info label="Phone">{e.phone}</Info>
            {e.email && <Info label="Email">{e.email}</Info>}
            {e.lga && <Info label="LGA">{e.lga}</Info>}
            {e.address && (
              <div className="col-span-2">
                <Info label="Residential address">{e.address}</Info>
              </div>
            )}
          </Section>

          {e.kinName && (
            <Section title="Next of kin">
              <Info label="Name">{e.kinName}</Info>
              <Info label="Relationship">{e.kinRelationship}</Info>
              <Info label="Phone">{e.kinPhone}</Info>
            </Section>
          )}

          <Section title="Plan & policy">
            <Info label="Plan">
              <span className="font-medium">{e.planName}</span>
              <div className="text-xs text-gray-500">
                {e.planPartner} · {e.planPrice}
              </div>
            </Info>
            <Info label="Policy period">
              {e.enrolled} → {e.expires}
            </Info>
            {e.facilityName && (
              <div className="col-span-2">
                <Info label="Primary facility">
                  <span className="font-medium">{e.facilityName}</span>
                  {e.facilityAddress && <div className="text-xs text-gray-500">{e.facilityAddress}</div>}
                </Info>
              </div>
            )}
            <div className="col-span-2">
              <FieldLabel>Policy lifecycle</FieldLabel>
              <div className="flex gap-2 mt-1 flex-wrap">
                {states.map((st) => (
                  <Tag key={st} tone={st === e.status ? statusTone(st) : "neutral"}>
                    {st}
                  </Tag>
                ))}
              </div>
            </div>
          </Section>

          {e.paymentMethod && (
            <Section title="Payment">
              <Info label="Method">{e.paymentMethod === "card" ? "Debit / credit card" : "Bank transfer"}</Info>
              <Info label="Amount">{e.amount !== null ? fmtN(e.amount) : null}</Info>
              <Info label="Reference">
                <span className="font-mono text-xs">{e.paymentRef}</span>
              </Info>
            </Section>
          )}

          <div className="mt-4">
            <FieldLabel>Transactions</FieldLabel>
            {e.txns.length === 0 ? (
              <p className="text-xs text-gray-400 py-1">No transactions on record.</p>
            ) : (
              e.txns.map((t) => (
                <div key={t.ref} className="flex justify-between items-center py-1.5 border-t border-black/5 text-sm">
                  <span className="font-mono text-xs">{t.ref}</span>
                  <span>{t.type}</span>
                  <span className="font-medium">{t.amountFmt}</span>
                  <Tag tone={t.tone}>{t.status}</Tag>
                </div>
              ))
            )}
          </div>

          {!web && (
            <p className="text-[11px] text-gray-400 mt-3">
              On the KADCHMA register — this number is administered outside AL-IHSAN, so only the details above are held here.
            </p>
          )}

          <DialogActions>
            <button onClick={onClose} className="text-sm font-semibold text-[#5d7416] bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-3 py-2">
              Close
            </button>
          </DialogActions>
        </>
      )}
    </Modal>
  );
}

export { Panel };
