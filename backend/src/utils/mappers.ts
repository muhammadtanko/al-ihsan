// Database rows -> the JSON the API returns. Passwords never leave this file's reach.
import type {
  Activity,
  ActivityFile,
  Claim,
  ClaimDocument,
  ClaimInvestigation,
  CodeRequest,
  CodeRequestItem,
  CodeRequestNote,
  Delivery,
  Enrollee,
  Facility,
  HealthPlan,
  Investigation,
  MessageTemplate,
  Plan,
  PlanBenefit,
  Transaction,
  User,
} from "@prisma/client";
import { enrolleeStatus } from "./enrollee-status";
import { defaultScreens, effectiveScreens, parseOverride, type ConsoleRole } from "./access";
import { flowOf } from "./transaction-flow";

export const facilityDto = (f: Facility) => ({
  id: f.id,
  code: f.code,
  name: f.name,
  tier: f.tier,
  lga: f.lga,
  phone: f.phone,
  services: f.services,
  status: f.status,
  address: f.address,
  ward: f.ward,
  primaryCare: f.primaryCare,
  secondaryCare: f.secondaryCare,
});

export const planDto = (p: Plan & { benefits: PlanBenefit[] }) => ({
  id: p.id,
  partner: p.partner,
  name: p.name,
  premium: p.premium,
  items: p.benefits.map((b) => [b.name, b.tariff] as [string, number]),
});

export const healthPlanDto = (p: HealthPlan) => ({
  id: p.id,
  name: p.name,
  price: p.price,
  priceLabel: p.priceLabel,
  description: p.description,
  benefits: p.benefits,
});

export type EnrolleeRow = Enrollee & {
  plan: (Plan & { benefits?: PlanBenefit[] }) | null;
  healthPlan: HealthPlan | null;
  facility: Facility | null;
};

// One shape for everyone enrolled — `source` says where they came from. Fields the
// source doesn't collect are null (KADCHMA entries have no address, next of kin, etc.).
export const enrolleeDto = (e: EnrolleeRow) => ({
  id: e.id,
  source: e.source as "KADCHMA" | "Website",
  hasPhoto: !!e.photo, // fetched from /enrollee/:id/photo
  name: e.name,
  firstName: e.firstName,
  middleName: e.middleName,
  lastName: e.lastName,
  kad: e.kad,
  enrollmentNumber: e.enrollmentNumber,
  phone: e.phone,
  email: e.email,
  address: e.address,
  lga: e.lga,
  dateOfBirth: e.dateOfBirth,
  gender: e.gender,
  maritalStatus: e.maritalStatus,
  nin: e.nin,
  kinName: e.kinName,
  kinRelationship: e.kinRelationship,
  kinPhone: e.kinPhone,
  // The plan they hold: a KADCHMA plan, or one of the website's plans.
  planId: e.planId,
  healthPlanId: e.healthPlanId,
  planName: e.plan?.name ?? e.healthPlan?.name ?? "—",
  planPartner: e.plan?.partner ?? (e.healthPlan ? "Website enrollment" : "—"),
  planPrice: e.plan ? `₦${e.plan.premium.toLocaleString("en-NG")} / yr` : (e.healthPlan?.priceLabel ?? "—"),
  facilityId: e.facilityId,
  facilityName: e.facility?.name ?? null,
  facilityAddress: e.facility ? [e.facility.address, e.facility.ward, e.facility.lga].filter(Boolean).join(", ") : null,
  status: enrolleeStatus(e),
  enrolledAt: e.enrolledAt,
  expiresAt: e.expiresAt,
  paymentMethod: e.paymentMethod as "card" | "transfer" | null,
  amount: e.amount,
  paymentRef: e.paymentRef,
  createdAt: e.createdAt,
});

export const requestItemDto = (i: CodeRequestItem & { notes?: CodeRequestNote[] }) => ({
  id: i.id,
  investigationId: i.investigationId,
  name: i.name,
  status: i.status as "Pending" | "Approved" | "Rejected" | "Reconsideration",
  reason: i.reason,
  round: i.round, // times it has been sent back for reconsideration
  final: i.final, // a rejection that can't be sent back again
  notes: (i.notes ?? []).map((n) => ({ id: n.id, kind: n.kind, text: n.text, by: n.by, at: n.createdAt })),
});

export const requestDto = (r: CodeRequest & { items: (CodeRequestItem & { notes?: CodeRequestNote[] })[] }) => ({
  items: r.items.map(requestItemDto),
  id: r.id,
  name: r.name,
  kad: r.kad,
  phone: r.phone,
  dx: r.dx,
  clinicalInvestigation: r.clinicalInvestigation,
  proc: r.proc,
  planId: r.planId,
  refId: r.refFacilityId,
  recvId: r.recvFacilityId,
  status: r.status,
  code: r.code,
  reason: r.reason,
  createdBy: r.createdBy,
  createdAt: r.createdAt,
  reviewedBy: r.reviewedBy,
  reviewedAt: r.reviewedAt,
  sent: r.sent,
});

export const claimDto = (c: Claim & { investigations: ClaimInvestigation[]; docs: ClaimDocument[] }) => ({
  id: c.id,
  name: c.name,
  kad: c.kad,
  facId: c.facilityId,
  dx: c.dx,
  amount: c.amount,
  linked: c.linked,
  status: c.status,
  reason: c.reason,
  submittedBy: c.submittedBy,
  date: c.createdAt,
  reviewedBy: c.reviewedBy,
  reviewedAt: c.reviewedAt,
  docs: c.docs.map((d) => ({
    id: d.id,
    file: d.file,
    size: d.size,
    kind: d.kind,
    uploadedBy: d.uploadedBy,
    uploadedAt: d.uploadedAt,
    downloadable: !!d.storedName,
  })),
  investigations: [...c.investigations]
    .sort((a, b) => a.position - b.position)
    .map((i) => ({ id: i.id, investigationId: i.investigationId, name: i.name, amount: i.amount })),
});

export const userDto = (u: User) => {
  const role = u.role as ConsoleRole;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role,
    title: u.title,
    dept: u.dept,
    status: u.status,
    facilityId: u.facilityId,
    accessOverride: parseOverride(u.accessOverride),
    defaultScreens: defaultScreens(role),
    screens: effectiveScreens(u),
  };
};

// The baseline price is internal: only people who manage the price list get it.
export const investigationDto = (i: Investigation, withBaseline = true) => ({
  id: i.id,
  category: i.category,
  service: i.service,
  baseline: withBaseline ? i.baseline : null,
  approved: i.approved,
});

export const transactionDto = (t: Transaction) => ({
  ref: t.ref,
  who: t.who,
  type: t.type,
  ...flowOf(t), // direction, source, claimId
  amount: t.amount,
  status: t.status,
  date: t.date,
});

export const templateDto = (t: MessageTemplate) => ({
  name: t.name,
  ch: t.channel,
  event: t.event,
  body: t.body,
});

export const deliveryDto = (d: Delivery) => ({
  id: String(d.id),
  time: d.time,
  to: d.to,
  ch: d.channel,
  tmpl: d.template,
  status: d.status,
});

export const activityDto = (a: Activity & { files: ActivityFile[] }) => ({
  id: a.id,
  title: a.title,
  category: a.category,
  date: a.date,
  location: a.location,
  description: a.description,
  createdBy: a.createdBy,
  createdById: a.createdById,
  createdAt: a.createdAt,
  // The stored file name stays on the server; files are fetched by id.
  files: a.files.map((f) => ({ id: f.id, kind: f.kind as "report" | "image", name: f.name, mime: f.mime, size: f.size })),
});
