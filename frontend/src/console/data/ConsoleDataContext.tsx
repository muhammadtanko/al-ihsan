// Console data layer. Every list comes from the API (TanStack Query) and every
// action calls it, then refreshes what it changed. The `useConsoleData()` shape
// is what the screens already used: lists, id lookups, and the derived "views"
// (request / claim / enrollee with their labels, tones and timeline steps).
//
// Which lists load depends on the pages the signed-in person has — the server
// refuses the rest — so a medical officer never asks for transactions, etc.
//
// Actions return a promise: the result on success, or `null`/`false` when the
// server refused — in which case the reason has already been shown as a toast.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { useToast } from "../components/Toast";
import { fmtN, isReqId, statusTone, type Tone } from "./utils";
import {
  toClaim,
  toDelivery,
  toEnrollee,
  toRequest,
  toTransaction,
  type ClaimDto,
  type DeliveryDto,
  type EnrolleeDto,
  type RequestDto,
  type TransactionDto,
} from "./mappers";
import type {
  Claim,
  CodeRequest,
  Delivery,
  Enrollee,
  Diagnosis,
  Facility,
  Investigation,
  MessageTemplate,
  NewClaimForm,
  NewFacilityForm,
  NewRequestForm,
  NewTransactionForm,
  Plan,
  ScreenId,
  Transaction,
} from "../types";

export interface RequestView extends CodeRequest {
  isReq: true;
  isClaim: false;
  tone: Tone;
  planName: string;
  partner: string;
  refName: string;
  recvName: string;
  codeShow: string;
  verifyLabel: string;
  items: (CodeRequest["items"][number] & { coverage: { tone: Tone; label: string } })[];
  partial: string | null; // "2 of 3 approved" when some investigations were turned down
  reconsidering: boolean; // some investigations were sent back and wait for a medical officer
  canAskReconsideration: boolean; // a facility can send rejected investigations back (any not marked final)
  queueStatus: string; // what the review queue calls it: "Reconsideration" while sent back, else its status
  decided: boolean;
  canStart: boolean;
  canDecide: boolean;
  response: string | null;
  notSent: boolean;
  steps: { label: string; time: string; on: boolean }[];
}

export interface ClaimView extends Claim {
  isReq: false;
  isClaim: true;
  tone: Tone;
  facName: string;
  planName: string;
  partner: string;
  amountFmt: string;
  docsN: string;
  verifyLabel: string;
  decided: boolean;
  canStart: boolean;
  canDecide: boolean;
  canPay: boolean;
  steps: { label: string; time: string; on: boolean }[];
}

export interface EnrolleeView extends Enrollee {
  tone: Tone;
  txns: (Transaction & { amountFmt: string; tone: Tone })[];
}

interface ConsoleDataContextValue {
  facilities: Facility[];
  plans: Plan[];
  enrollees: Enrollee[];
  requests: CodeRequest[];
  claims: Claim[];
  txns: Transaction[];
  templates: MessageTemplate[];
  deliveries: Delivery[];
  investigations: Investigation[];
  diagnoses: Diagnosis[];

  // True while the first load of any list is still running; `error` is the
  // reason a list couldn't be loaded (e.g. the server is unreachable).
  loading: boolean;
  error: string | null;

  planById: (id: string) => Plan;
  facilityById: (id: string) => Facility | { name: string; code: string; tier: string };
  investigationById: (id: string) => Investigation | undefined;
  requestView: (id: string) => RequestView | null;
  claimView: (id: string) => ClaimView | null;
  enrolleeView: (id: string) => EnrolleeView | null;

  startReview: (id: string) => Promise<boolean>;
  // For a code request, `code` is the authorisation code the server allocated.
  // For a code request, `items` gives the decision on each investigation (all approved if left out).
  approve: (id: string, items?: { id: string; approved: boolean; reason?: string }[]) => Promise<{ code: string | null } | null>;
  reject: (id: string, reason: string, items?: { id: string; reason?: string }[]) => Promise<boolean>;
  // A facility sends rejected investigations back, with extra clinical notes.
  requestReconsideration: (id: string, itemIds: string[], notes: string) => Promise<boolean>;
  // A medical officer decides what was sent back.
  decideReconsideration: (
    id: string,
    decisions: { id: string; decision: "approve" | "reject"; final?: boolean; comment?: string }[],
  ) => Promise<{ code: string | null } | null>;
  markSent: (id: string) => Promise<boolean>;
  submitCodeRequest: (form: NewRequestForm) => Promise<string | null>;
  submitClaim: (form: NewClaimForm) => Promise<string | null>;
  // Proof of payment (receipts, transfer confirmations) can be attached while marking paid, or later.
  markClaimPaid: (id: string, proofs?: File[]) => Promise<boolean>;
  attachPaymentProof: (claimId: string, files: File[]) => Promise<boolean>;
  removePaymentProof: (claimId: string, docId: string) => Promise<boolean>;
  addFacility: (form: NewFacilityForm) => Promise<boolean>;
  recordTransaction: (form: NewTransactionForm) => Promise<boolean>;
  updateInvestigation: (id: string, patch: Partial<Omit<Investigation, "id">>) => Promise<boolean>;
  updateClaimInvestigationAmount: (claimId: string, itemId: string, amount: number) => Promise<boolean>;
  removeClaimInvestigation: (claimId: string, itemId: string) => Promise<boolean>;
}

const ConsoleDataContext = createContext<ConsoleDataContextValue | undefined>(undefined);

const UNKNOWN_FACILITY = { name: "—", code: "—", tier: "—" };
const UNKNOWN_PLAN: Plan = { id: "", partner: "—", name: "Unknown — unverified", premium: 0, items: [] };

function coverageFor(plan: Plan, proc: string): { tone: Tone; label: string } {
  const p = proc.toLowerCase();
  const words = p.split(/[^a-z]+/).filter((w) => w.length >= 5);
  const hit = plan.items.find(([name]) => {
    const n = name.toLowerCase();
    return n.includes(p) || p.includes(n) || words.some((w) => n.includes(w));
  });
  return hit
    ? { tone: "accent", label: `Covered: ${hit[0]} — tariff ${fmtN(hit[1])}` }
    : { tone: "neutral", label: "No matching benefit item — review manually" };
}

// The WhatsApp reply, e.g. "Kadchma/AL-IHSANTPA/Lawal Anas/001009/Code approved".
// When only some investigations were approved, a second line says which were not.
function responseFor(r: CodeRequest): string | null {
  if (r.status === "Approved") {
    const refused = r.items.filter((i) => i.status === "Rejected");
    const again = r.items.filter((i) => i.status === "Approved" && i.round > 0);
    const note = [
      again.length ? `Approved on reconsideration: ${again.map((i) => i.name).join("; ")}` : "",
      refused.length ? `Not approved: ${refused.map((i) => (i.reason ? `${i.name} (${i.reason})` : i.name)).join("; ")}` : "",
    ]
      .filter(Boolean)
      .map((l) => `\n${l}`)
      .join("");
    return `Kadchma/AL-IHSANTPA/${r.name}/${r.code}/Code approved${note}`;
  }
  if (r.status === "Rejected") return `Kadchma/AL-IHSANTPA/${r.name}/Code rejected/${r.reason ?? ""}`;
  return null;
}


// The keys under ["console", …] that a change can make stale.
type Dataset = "report" | "requests" | "claims" | "transactions" | "deliveries" | "enrollees" | "facilities" | "investigations" | "dashboard" | "codes";

export function ConsoleDataProvider({ children }: { children: ReactNode }) {
  const { user, screens } = useConsoleAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const signedIn = !!user;
  const can = (...needed: ScreenId[]) => signedIn && needed.some((s) => screens.includes(s));

  const facilitiesQ = useQuery({ queryKey: ["console", "facilities"], queryFn: () => http.get<Facility[]>("/facility"), enabled: signedIn });
  const plansQ = useQuery({ queryKey: ["console", "plans"], queryFn: () => http.get<Plan[]>("/plan"), enabled: signedIn });
  const investigationsQ = useQuery({
    queryKey: ["console", "investigations"],
    queryFn: () => http.get<Investigation[]>("/investigation"),
    enabled: signedIn,
  });
  const diagnosesQ = useQuery({
    queryKey: ["console", "diagnoses"],
    queryFn: () => http.get<Diagnosis[]>("/diagnosis"),
    enabled: signedIn,
    staleTime: 5 * 60_000,
  });
  const requestsQ = useQuery({
    queryKey: ["console", "requests"],
    queryFn: async () => (await http.get<RequestDto[]>("/request")).map(toRequest),
    enabled: can("requests", "queue", "dashboard"),
  });
  const claimsQ = useQuery({
    queryKey: ["console", "claims"],
    queryFn: async () => (await http.get<ClaimDto[]>("/claim")).map(toClaim),
    enabled: can("claims", "queue", "dashboard", "facility-portal"),
  });
  const txnsQ = useQuery({
    queryKey: ["console", "transactions"],
    queryFn: async () => (await http.get<TransactionDto[]>("/transaction")).map(toTransaction),
    enabled: can("transactions"),
  });
  const enrolleesQ = useQuery({
    queryKey: ["console", "enrollees"],
    queryFn: () => http.get<EnrolleeDto[]>("/enrollee"),
    enabled: can("enrollees"),
  });
  const templatesQ = useQuery({
    queryKey: ["console", "templates"],
    queryFn: () => http.get<MessageTemplate[]>("/notification/templates"),
    enabled: can("notifications"),
  });
  const deliveriesQ = useQuery({
    queryKey: ["console", "deliveries"],
    queryFn: async () => (await http.get<DeliveryDto[]>("/notification/deliveries")).map(toDelivery),
    enabled: can("notifications"),
  });

  const facilities = useMemo(() => facilitiesQ.data ?? [], [facilitiesQ.data]);
  const plans = useMemo(() => plansQ.data ?? [], [plansQ.data]);
  const investigations = useMemo(() => investigationsQ.data ?? [], [investigationsQ.data]);
  const diagnoses = useMemo(() => diagnosesQ.data ?? [], [diagnosesQ.data]);
  const requests = useMemo(() => requestsQ.data ?? [], [requestsQ.data]);
  const claims = useMemo(() => claimsQ.data ?? [], [claimsQ.data]);
  const txns = useMemo(() => txnsQ.data ?? [], [txnsQ.data]);
  const templates = useMemo(() => templatesQ.data ?? [], [templatesQ.data]);
  const deliveries = useMemo(() => deliveriesQ.data ?? [], [deliveriesQ.data]);
  const enrollees = useMemo(() => (enrolleesQ.data ?? []).map(toEnrollee), [enrolleesQ.data]);

  const queries = [facilitiesQ, plansQ, investigationsQ, diagnosesQ, requestsQ, claimsQ, txnsQ, enrolleesQ, templatesQ, deliveriesQ];
  const loading = queries.some((q) => q.isLoading);
  const error = queries.find((q) => q.error && !q.data)?.error;

  const planById = useCallback((id: string) => plans.find((p) => p.id === id) ?? UNKNOWN_PLAN, [plans]);
  const facilityById = useCallback(
    (id: string) => facilities.find((f) => f.id === id) ?? UNKNOWN_FACILITY,
    [facilities],
  );
  const investigationById = useCallback(
    (id: string) => investigations.find((i) => i.id === id),
    [investigations],
  );

  const requestView = useCallback(
    (id: string): RequestView | null => {
      const r = requests.find((x) => x.id === id);
      if (!r) return null;
      const plan = planById(r.planId);
      const recvName = facilityById(r.recvId).name;
      const refName = facilityById(r.refId).name;
      const decided = r.status === "Approved" || r.status === "Rejected";
      const response = responseFor(r);
      return {
        ...r,
        isReq: true,
        isClaim: false,
        tone: statusTone(r.status),
        planName: plan.name,
        partner: plan.partner,
        refName,
        recvName,
        codeShow: r.code ?? "—",
        verifyLabel: r.verified ? "Verified enrollee record" : "Unverified — captured as entered",
        items: r.items.map((i) => ({ ...i, coverage: coverageFor(plan, i.name) })),
        partial:
          r.status === "Approved" && r.items.some((i) => i.status === "Rejected")
            ? `${r.items.filter((i) => i.status === "Approved").length} of ${r.items.length} approved`
            : null,
        reconsidering: r.items.some((i) => i.status === "Reconsideration"),
        canAskReconsideration: user?.role === "facility" && r.items.some((i) => i.status === "Rejected" && !i.final),
        queueStatus: r.items.some((i) => i.status === "Reconsideration") ? "Reconsideration" : r.status,
        decided,
        canStart: r.status === "Pending",
        canDecide: r.status === "Under Review",
        response,
        notSent: decided && r.sent === "Not sent",
        steps: [
          { label: "Pending", time: r.createdAt, on: true },
          { label: "Under Review", time: r.reviewedBy ?? "—", on: r.status !== "Pending" },
          { label: r.status === "Rejected" ? "Rejected" : "Approved", time: r.reviewedAt ?? "—", on: decided },
          { label: "Response sent", time: r.sent === "Not sent" ? "—" : r.sent, on: r.sent !== "Not sent" },
        ],
      };
    },
    [requests, planById, facilityById, user],
  );

  const claimView = useCallback(
    (id: string): ClaimView | null => {
      const c = claims.find((x) => x.id === id);
      if (!c) return null;
      const plan = c.planId ? planById(c.planId) : UNKNOWN_PLAN;
      const decided = c.status === "Approved" || c.status === "Rejected" || c.status === "Paid";
      return {
        ...c,
        isReq: false,
        isClaim: true,
        tone: statusTone(c.status),
        facName: facilityById(c.facId).name,
        planName: plan.name,
        partner: plan.partner,
        amountFmt: fmtN(c.amount),
        docsN: c.docs.length + (c.docs.length === 1 ? " file" : " files"),
        verifyLabel: c.verified ? "Verified enrollee record" : "Unverified — captured as entered",
        decided,
        canStart: c.status === "Submitted",
        canDecide: c.status === "Under Review",
        canPay: c.status === "Approved",
        steps: [
          { label: "Submitted", time: c.date, on: true },
          { label: "Under Review", time: c.reviewedBy ?? "—", on: c.status !== "Submitted" },
          { label: c.status === "Rejected" ? "Rejected" : "Approved", time: c.reviewedAt ?? "—", on: decided },
          { label: "Paid", time: c.status === "Paid" ? "done" : "—", on: c.status === "Paid" },
        ],
      };
    },
    [claims, planById, facilityById],
  );

  const enrolleeView = useCallback(
    (id: string): EnrolleeView | null => {
      const e = enrollees.find((x) => x.id === id);
      if (!e) return null;
      return {
        ...e,
        tone: statusTone(e.status),
        txns: e.transactions.map((t) => ({ ...t, amountFmt: fmtN(t.amount), tone: statusTone(t.status) })),
      };
    },
    [enrollees],
  );

  // Runs an API call; on success refreshes the lists it touched, on failure
  // shows the server's reason and yields `null`.
  const run = useCallback(
    async <T,>(call: () => Promise<T>, changed: Dataset[]): Promise<T | null> => {
      try {
        const result = await call();
        await Promise.all(changed.map((key) => qc.invalidateQueries({ queryKey: ["console", key] })));
        return result;
      } catch (err) {
        toast(errorMessage(err));
        return null;
      }
    },
    [qc, toast],
  );

  const base = (id: string) => (isReqId(id) ? `/request/${id}` : `/claim/${id}`);
  const touched = (id: string): Dataset[] => (isReqId(id) ? ["requests", "dashboard"] : ["claims", "dashboard", "report"]);

  const startReview = useCallback(
    async (id: string) => (await run(() => http.post(`${base(id)}/start-review`), touched(id))) !== null,
    [run],
  );

  const approve = useCallback(
    async (id: string, items?: { id: string; approved: boolean; reason?: string }[]) => {
      const res = await run(() => http.post<{ code?: string | null }>(`${base(id)}/approve`, items && { items }), touched(id));
      return res ? { code: res.code ?? null } : null;
    },
    [run],
  );

  const reject = useCallback(
    async (id: string, reason: string, items?: { id: string; reason?: string }[]) =>
      (await run(() => http.post(`${base(id)}/reject`, { reason: reason.trim() || undefined, items }), touched(id))) !== null,
    [run],
  );

  const requestReconsideration = useCallback(
    async (id: string, itemIds: string[], notes: string) =>
      (await run(() => http.post(`/request/${id}/reconsideration`, { itemIds, notes }), ["requests", "dashboard", "codes"])) !== null,
    [run],
  );

  const decideReconsideration = useCallback(
    async (id: string, decisions: { id: string; decision: "approve" | "reject"; final?: boolean; comment?: string }[]) => {
      const res = await run(() => http.post<{ code?: string | null }>(`/request/${id}/reconsideration/decide`, { items: decisions }), ["requests", "dashboard", "codes", "deliveries"]);
      return res ? { code: res.code ?? null } : null;
    },
    [run],
  );

  const markSent = useCallback(
    async (id: string) => (await run(() => http.post(`/request/${id}/sent`), ["requests", "deliveries"])) !== null,
    [run],
  );

  const submitCodeRequest = useCallback(
    async (form: NewRequestForm) => {
      const res = await run(
        () =>
          http.post<{ id: string }>("/request", {
            name: form.name,
            kad: form.kad,
            phone: form.phone,
            dx: form.dx,
            clinicalInvestigation: form.clinicalInvestigation.trim() || undefined,
            items: form.items.map((i) => (i.investigationId ? { investigationId: i.investigationId } : { name: i.name })),
            planId: form.planId,
            refId: form.refId,
            recvId: form.recvId,
          }),
        ["requests", "dashboard"],
      );
      return res?.id ?? null;
    },
    [run],
  );

  const submitClaim = useCallback(
    async (form: NewClaimForm) => {
      const data = new FormData();
      data.set("name", form.name);
      data.set("kad", form.kad);
      if (form.linked.trim()) data.set("linked", form.linked);
      data.set(
        "investigations",
        JSON.stringify(
          form.investigations.map((row) => ({
            investigationId: row.investigationId,
            amount: Number(row.amount.replace(/[^0-9]/g, "")) || undefined,
          })),
        ),
      );
      if (form.file) data.set("document", form.file);
      const res = await run(() => http.upload<{ id: string }>("/claim", data), ["claims", "dashboard", "codes"]);
      return res?.id ?? null;
    },
    [run],
  );

  const proofForm = (files: File[]) => {
    const data = new FormData();
    files.forEach((f) => data.append("proofs", f));
    return data;
  };

  const markClaimPaid = useCallback(
    async (id: string, proofs: File[] = []) =>
      (await run(
        () => (proofs.length ? http.upload(`/claim/${id}/pay`, proofForm(proofs)) : http.post(`/claim/${id}/pay`)),
        ["claims", "transactions", "dashboard", "report"],
      )) !== null,
    [run],
  );

  const attachPaymentProof = useCallback(
    async (claimId: string, files: File[]) =>
      (await run(() => http.upload(`/claim/${claimId}/payment-proof`, proofForm(files)), ["claims", "report"])) !== null,
    [run],
  );

  const removePaymentProof = useCallback(
    async (claimId: string, docId: string) =>
      (await run(() => http.delete(`/claim/${claimId}/document/${docId}`), ["claims", "report"])) !== null,
    [run],
  );

  const addFacility = useCallback(
    async (form: NewFacilityForm) => (await run(() => http.post("/facility", form), ["facilities"])) !== null,
    [run],
  );

  const recordTransaction = useCallback(
    async (form: NewTransactionForm) =>
      (await run(
        () => http.post("/transaction", { who: form.who, type: form.type, amount: Number(form.amount.replace(/[^0-9]/g, "")) }),
        ["transactions", "enrollees", "report"],
      )) !== null,
    [run],
  );

  const updateInvestigation = useCallback(
    async (id: string, patch: Partial<Omit<Investigation, "id">>) =>
      (await run(() => http.put(`/investigation/${id}`, patch), ["investigations"])) !== null,
    [run],
  );

  const updateClaimInvestigationAmount = useCallback(
    async (claimId: string, itemId: string, amount: number) =>
      (await run(() => http.patch(`/claim/${claimId}/investigation/${itemId}`, { amount }), ["claims", "dashboard", "report"])) !== null,
    [run],
  );

  const removeClaimInvestigation = useCallback(
    async (claimId: string, itemId: string) =>
      (await run(() => http.delete(`/claim/${claimId}/investigation/${itemId}`), ["claims", "dashboard", "report"])) !== null,
    [run],
  );

  const value = useMemo<ConsoleDataContextValue>(
    () => ({
      facilities,
      plans,
      enrollees,
      requests,
      claims,
      txns,
      templates,
      deliveries,
      investigations,
      diagnoses,
      loading,
      error: error ? errorMessage(error) : null,
      planById,
      facilityById,
      investigationById,
      requestView,
      claimView,
      enrolleeView,
      startReview,
      approve,
      reject,
      requestReconsideration,
      decideReconsideration,
      markSent,
      submitCodeRequest,
      submitClaim,
      markClaimPaid,
      attachPaymentProof,
      removePaymentProof,
      addFacility,
      recordTransaction,
      updateInvestigation,
      updateClaimInvestigationAmount,
      removeClaimInvestigation,
    }),
    [
      facilities,
      plans,
      enrollees,
      requests,
      claims,
      txns,
      templates,
      deliveries,
      investigations,
      diagnoses,
      loading,
      error,
      planById,
      facilityById,
      investigationById,
      requestView,
      claimView,
      enrolleeView,
      startReview,
      approve,
      reject,
      requestReconsideration,
      decideReconsideration,
      markSent,
      submitCodeRequest,
      submitClaim,
      markClaimPaid,
      attachPaymentProof,
      removePaymentProof,
      addFacility,
      recordTransaction,
      updateInvestigation,
      updateClaimInvestigationAmount,
      removeClaimInvestigation,
    ],
  );

  return <ConsoleDataContext.Provider value={value}>{children}</ConsoleDataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConsoleData(): ConsoleDataContextValue {
  const ctx = useContext(ConsoleDataContext);
  if (!ctx) throw new Error("useConsoleData must be used within a ConsoleDataProvider");
  return ctx;
}
