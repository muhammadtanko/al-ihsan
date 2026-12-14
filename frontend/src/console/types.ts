// Types for the AL-IHSAN TPA Operations Console — modeled directly on
// `Prototype for internal platform /AL-IHSAN Console.dc.html` and the system
// design doc it cites ( references throughout the console UI point back to
// `uploads/AL-IHSAN_System_Design.md`). Data comes from the API (see
// data/ConsoleDataContext.tsx and data/mappers.ts).

export type ConsoleRole =
  | "administrator"
  | "desk-officer"
  | "medical-officer"
  | "hr-staff"
  | "finance-officer"
  | "facility";

export type ScreenId =
  | "dashboard"
  | "requests"
  | "queue"
  | "claims"
  | "enrollees"
  | "facilities"
  | "transactions"
  | "hr"
  | "notifications"
  | "facility-portal"
  | "investigation-prices"
  | "access"
  | "approved-claims"
  | "audit"
  | "activities"
  | "reports"
  | "payments"
  | "documents"
  | "price-list";

export type UserStatus = "Active" | "On leave" | "Disabled";

// A console login as returned by the API. `screens` is what this person may open
// right now (role defaults plus any change an administrator made); the server
// enforces the same list on every request.
export interface ConsoleUser {
  id: string;
  name: string;
  title: string;
  role: ConsoleRole;
  email: string;
  dept: string;
  status: UserStatus;
  // Set on facility accounts: the facility record this login submits claims for.
  facilityId: string | null;
  screens: ScreenId[];
  defaultScreens: ScreenId[];
  // The administrator's custom page list, or null while on the role's defaults.
  accessOverride: ScreenId[] | null;
}

export type FacilityTier = "Primary" | "Secondary" | "Tertiary";
export type FacilityStatus = "Accredited" | "Pending" | "Suspended";

export interface Facility {
  id: string;
  code: string;
  name: string;
  tier: FacilityTier;
  lga: string;
  phone: string;
  services: string;
  status: FacilityStatus;
  address?: string | null;
  ward?: string | null;
  // Codes this facility has requested; sent only to people who can open the Facilities page.
  codesRequested?: number;
}

// A sample diagnosis offered as a suggestion on the code-request form.
export interface Diagnosis {
  id: string;
  name: string;
  category: string;
}

// An approved authorisation code a facility can attach to a claim.
export interface ApprovedCode {
  id: string;
  code: string;
  name: string;
  kad: string;
  phone: string;
  dx: string;
  clinicalInvestigation: string | null; // findings and tests done so far, supporting the request
  proc: string; // the approved investigations
  items: RequestItem[];
  plan: string;
  referredBy: string;
  approvedAt: string | null;
  claims: number; // claims this facility has already raised against the code
}

// One row of the approved-claims report.
export interface ApprovedClaimRow {
  id: string;
  name: string;
  kad: string;
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  services: string;
  amount: number;
  linked: string;
  status: "Approved" | "Paid";
  approvedBy: string | null;
  approvedAt: string;
  submittedAt: string;
  paymentProofs: number;
}

export interface ApprovedClaimsReport {
  rows: ApprovedClaimRow[];
  totals: {
    count: number;
    amount: number;
    paidAmount: number;
    awaitingPaymentAmount: number;
    byFacility: { facilityId: string; facilityName: string; count: number; amount: number }[];
  };
}

export interface TransactionsReport {
  rows: (Omit<Transaction, "date"> & { date: string })[];
  totals: {
    count: number;
    // Confirmed entries only — pending and failed ones are reported apart.
    incoming: { count: number; amount: number };
    outgoing: { count: number; amount: number };
    net: number;
    pending: { count: number; amount: number };
    failed: { count: number; amount: number };
    bySource: { source: string; direction: string; count: number; amount: number }[];
  };
}

// One entry in the audit trail.
export interface AuditEntry {
  id: number;
  at: string;
  actorId: string | null;
  actorName: string;
  actorRole: string | null;
  action: string; // area.verb, e.g. "claim.approve"
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
}

export interface AuditPage {
  rows: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface AuditOptions {
  actors: { id: string; name: string }[];
  actions: string[];
  entityTypes: string[];
}

// Approved and rejected authorisation codes tied to a person or a facility.
export interface CodeStats {
  total: number;
  pending: number;
  underReview: number;
  approved: number;
  rejected: number;
  decided: number;
  approvalRate: number | null; // % of decided requests that were approved (null until something is decided)
  rejectionRate: number | null;
}

export interface CodeSummary {
  id: string;
  items: RequestItem[];
  name: string;
  kad: string;
  dx: string;
  clinicalInvestigation: string | null; // findings and tests done so far, supporting the request
  proc: string;
  status: "Approved" | "Rejected";
  code: string | null;
  reason: string | null;
  refId: string;
  refName: string;
  recvId: string;
  recvName: string;
  createdBy: string;
  createdById: string | null;
  createdAt: string;
  reviewedBy: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
}

export interface CodeGroup {
  stats: CodeStats;
  items: CodeSummary[];
}

export interface UserCodes {
  requested: CodeGroup; // requests this person recorded (desk officer, facility account)
  decided: CodeGroup; // requests this person approved or rejected (medical officer)
}

export interface FacilityCodes {
  requested: CodeGroup; // codes this facility asked for (it is the referring facility)
  received: CodeGroup; // codes issued for patients it is receiving
}

// How a medical officer is doing: what they decided and how long it took. `turnaround` runs
// from the item being created to the decision (it includes waiting in the queue);
// `reviewTime` from the officer picking it up to deciding, when that was recorded.
export interface KpiTiming {
  sample: number;
  avgHours: number | null;
  medianHours: number | null;
  fastestHours: number | null;
  slowestHours: number | null;
}

export interface ReviewerKpi {
  decided: number;
  approved: number;
  rejected: number;
  approvalRate: number | null;
  underReview: number;
  oldestUnderReviewHours: number | null;
  turnaround: KpiTiming;
  reviewTime: KpiTiming;
  within24hRate: number | null;
  last7Days: number;
  last30Days: number;
  daily: { date: string; count: number }[];
}

export interface ReviewerKpis {
  codes: ReviewerKpi;
  claims: ReviewerKpi;
}

export interface ReviewerRow extends ReviewerKpis {
  id: string;
  name: string;
  role: string;
  status: string;
  title: string;
}

export type BenefitItem = [name: string, tariff: number];

export interface Plan {
  id: string;
  partner: string;
  name: string;
  premium: number;
  items: BenefitItem[];
}

export type EnrolleeStatus = "Pending Payment" | "Active" | "Expiring" | "Expired";

export type EnrolleeSource = "KADCHMA" | "Website";

// Everyone enrolled, one shape whatever the source. KADCHMA entries (administered
// outside this system, captured as entered) carry only a few details; website
// sign-ups carry the whole enrollment form. Fields a source doesn't collect are null.
export interface Enrollee {
  id: string;
  source: EnrolleeSource;
  hasPhoto: boolean;
  name: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  // The enrollee number: their KADCHMA number, or the number issued to a website sign-up.
  kad: string;
  enrollmentNumber: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  lga: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  maritalStatus: string | null;
  nin: string | null; // National Identification Number, when the person gave one
  kinName: string | null;
  kinRelationship: string | null;
  kinPhone: string | null;
  // The plan they hold, already described (a KADCHMA plan or one of the website's plans).
  planId: string | null;
  planName: string;
  planPartner: string;
  planPrice: string;
  facilityId: string | null;
  facilityName: string | null;
  facilityAddress: string | null;
  status: EnrolleeStatus;
  enrolledAt: string | null;
  expiresAt: string | null;
  paymentMethod: "card" | "transfer" | null;
  amount: number | null;
  paymentRef: string | null;
  // Policy dates for display, e.g. "Jul 30, 2026" ("—" when none).
  enrolled: string;
  expires: string;
  // Their payments on the ledger.
  transactions: Transaction[];
}

export type RequestStatus = "Pending" | "Under Review" | "Approved" | "Rejected";

// One investigation asked for on a code request; the medical officer decides each.
export interface RequestItem {
  id: string;
  investigationId: string | null; // from the price list; null when typed by hand
  name: string;
  status: "Pending" | "Approved" | "Rejected" | "Reconsideration";
  reason: string | null;
  round: number; // how many times it has been sent back for reconsideration
  final: boolean; // a rejection that can't be sent back again
  notes: RequestNote[]; // the facility's extra clinical notes and the officer's decisions, oldest first
}

export interface RequestNote {
  id: number;
  kind: "Facility notes" | "Reconsideration decision";
  text: string;
  by: string;
  at: string;
}

export interface CodeRequest {
  id: string;
  createdIso: string; // when it was recorded, unformatted (for filtering)
  items: RequestItem[];
  name: string;
  kad: string;
  phone: string;
  dx: string;
  clinicalInvestigation: string | null; // findings and tests done so far, supporting the request
  proc: string;
  planId: string;
  refId: string;
  recvId: string;
  status: RequestStatus;
  code: string | null;
  reason: string | null;
  createdBy: string;
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  sent: "Not sent" | "Sent — manual";
  // The enrollee number matches a known enrollee.
  verified: boolean;
}

export type ClaimStatus = "Submitted" | "Under Review" | "Approved" | "Rejected" | "Paid";

export interface ClaimDocument {
  id: string;
  file: string;
  size: string;
  // True when the file itself is stored and can be downloaded.
  downloadable: boolean;
  // "supporting" came with the claim; "payment-proof" was attached by an administrator once paid.
  kind: "supporting" | "payment-proof";
  uploadedBy: string | null;
  uploadedAt: string;
}

// Master, system-wide price list — sourced from `data/kadchma_pricing_structure.json`
// (KADCHMA's approved tariff document) and admin-managed from there on (see
// InvestigationsAdminPage). `category` is one of that document's section
// names (e.g. "X-Rays", "Haematology") — free-form, not a fixed union, since
// it's derived straight from the source document's categories.
export interface Investigation {
  id: string;
  service: string;
  category: string;
  baseline: number | null; // internal; only people who manage prices receive it
  approved: number;
}

// One priced line-item on a claim. `name`/`amount` are a snapshot taken at
// submission time (from the master Investigation price list, or edited by a
// medical officer during review) — later changes to the master price list
// don't retroactively change claims already submitted.
export interface ClaimInvestigationItem {
  id: string;
  investigationId: string;
  name: string;
  amount: number;
}

export interface Claim {
  id: string;
  createdIso: string; // when it was submitted, unformatted (for filtering)
  name: string;
  kad: string;
  facId: string;
  dx: string;
  amount: number;
  linked: string;
  status: ClaimStatus;
  reason: string | null;
  docs: ClaimDocument[];
  submittedBy: string;
  date: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  // Present on claims submitted through the itemised investigations flow;
  // empty on older/legacy claims which only ever had a single dx + amount.
  investigations?: ClaimInvestigationItem[];
  // The enrollee number matches a known enrollee, and the plan that enrollee holds.
  verified: boolean;
  planId: string | null;
}

export type TransactionType = "Premium" | "Premium refund" | "Facility payment";
export type TransactionStatus = "Pending" | "Confirmed" | "Failed";

// Which way the money moved, and what it was for.
export type TransactionDirection = "Incoming" | "Outgoing";
export type TransactionSource = "Self-enrollment" | "Claim payment" | "Refund" | "Manual entry";

export interface Transaction {
  ref: string;
  who: string;
  type: TransactionType;
  direction: TransactionDirection;
  source: TransactionSource;
  claimId: string | null; // the claim a facility payment settles
  amount: number;
  status: TransactionStatus;
  date: string;
}

export type StaffRole =
  | "Administrator"
  | "Medical Officer"
  | "Desk Officer"
  | "HR Staff"
  | "Finance Officer"
  | "Facility";

export type NotificationChannel = "Email" | "WhatsApp";

export interface MessageTemplate {
  name: string;
  ch: NotificationChannel;
  event: string;
  body: string;
}

export type DeliveryStatus = "Delivered" | "Sent" | "Sent — manual" | "Queued" | "Failed";

export interface Delivery {
  id: string;
  time: string;
  timeIso: string; // unformatted, for filtering
  to: string;
  ch: NotificationChannel;
  tmpl: string;
  status: DeliveryStatus;
}

export interface NewRequestForm {
  wa: string;
  name: string;
  kad: string;
  phone: string;
  dx: string;
  clinicalInvestigation: string;
  items: { investigationId?: string; name: string }[];
  planId: string;
  refId: string;
  recvId: string;
}

export interface NewFacilityForm {
  name: string;
  code: string;
  tier: FacilityTier;
  lga: string;
  phone: string;
}

export interface NewTransactionForm {
  who: string;
  amount: string;
  type: TransactionType;
}

export interface NewClaimInvestigationRow {
  // The approved line on the authorisation code that is being claimed.
  id: string;
  // Null when the approved investigation isn't on the price list.
  investigationId: string | null;
  name: string;
  amount: string;
}

export interface NewClaimForm {
  name: string;
  kad: string;
  linked: string;
  // Optional supporting document (PDF or image), uploaded with the claim.
  file: File | null;
  investigations: NewClaimInvestigationRow[];
}

// Numbers behind the management dashboard (GET /analytics/dashboard).
export interface DashboardStats {
  enrollees: {
    total: number;
    active: number;
    expired: number;
    pendingPayment: number;
    viaWebsite: number;
    newLast30Days: number;
    expiringWithinDays: number;
    expiring: { name: string; ref: string; expires: string; source: "KADCHMA" | "Website" }[];
    byPlan: { plan: string; count: number }[];
  };
  review: { queueSize: number; pendingRequests: number; pendingClaims: number; claimsPipeline: number };
  codes: { approved: number; rejected: number; approvalRate: number };
}
