// The data each page can export as a spreadsheet. A dataset says which page grants
// it, and builds one row per record, keyed by the record's id so the caller can ask
// for exactly the rows it is showing. Facility accounts only ever get their own.

import { prisma } from "../connections/prisma.conn";
import analyticsController from "../controllers/analytics.controller";
import type { AuthUser } from "../middlewares/auth.middleware";
import { effectiveScreens, parseOverride, ROLE_LABEL, SCREENS, type ConsoleRole, type ScreenId } from "./access";
import { enrolleeStatus } from "./enrollee-status";

type Cell = string | number | null;

export interface Sheet {
  header: string[];
  rows: { id: string; cells: Cell[] }[];
}

export interface Dataset {
  screens: ScreenId[]; // any one of these pages grants it
  label: string;
  // `params` carries anything a dataset can be narrowed by besides its rows (e.g. a date window).
  build: (user: AuthUser, params: Record<string, string>) => Promise<Sheet>;
}

const day = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const moment = (d: Date | null) => (d ? `${d.toISOString().slice(0, 16).replace("T", " ")} UTC` : "");
const own = (user: AuthUser) => (user.role === "facility" ? (user.facilityId ?? "none") : null);
const names = async () => new Map((await prisma.facility.findMany({ select: { id: true, name: true } })).map((f) => [f.id, f.name]));

export const DATASETS: Record<string, Dataset> = {
  requests: {
    screens: ["requests", "queue", "dashboard", "facility-portal"],
    label: "pre-authorisation-code-requests",
    async build(user) {
      const mine = own(user);
      const list = await prisma.codeRequest.findMany({
        where: mine ? { OR: [{ refFacilityId: mine }, { recvFacilityId: mine }] } : {},
        include: { items: { orderBy: { position: "asc" } }, plan: true, refFacility: true, recvFacility: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        header: ["Reference", "Created", "Enrollee", "Enrollee number", "Phone", "Plan", "Diagnosis", "Requested", "Approved", "Rejected", "Referring facility", "Receiving facility", "Status", "Code", "Reason", "Recorded by", "Decided by", "Decided on", "Response"],
        rows: list.map((r) => ({
          id: r.id,
          cells: [
            r.id, moment(r.createdAt), r.name, r.kad, r.phone, r.plan.name, r.dx, r.proc,
            r.items.filter((i) => i.status === "Approved").map((i) => i.name).join("; "),
            r.items.filter((i) => i.status === "Rejected").map((i) => (i.reason ? `${i.name} (${i.reason})` : i.name)).join("; "),
            r.refFacility.name, r.recvFacility.name, r.status, r.code, r.reason, r.createdBy, r.reviewedBy, moment(r.reviewedAt), r.sent,
          ],
        })),
      };
    },
  },
  claims: {
    screens: ["claims", "queue", "dashboard", "facility-portal"],
    label: "claims",
    async build(user) {
      const mine = own(user);
      const list = await prisma.claim.findMany({
        where: mine ? { facilityId: mine } : {},
        include: { facility: true, docs: true },
        orderBy: { createdAt: "desc" },
      });
      return {
        header: ["Reference", "Submitted", "Enrollee", "Enrollee number", "Facility", "Services", "Amount (NGN)", "Linked code", "Status", "Reason", "Submitted by", "Decided by", "Decided on", "Documents"],
        rows: list.map((c) => ({
          id: c.id,
          cells: [c.id, moment(c.createdAt), c.name, c.kad, c.facility.name, c.dx, c.amount, c.linked, c.status, c.reason, c.submittedBy, c.reviewedBy, moment(c.reviewedAt), c.docs.length],
        })),
      };
    },
  },
  enrollees: {
    screens: ["enrollees"],
    label: "enrollees",
    async build() {
      const list = await prisma.enrollee.findMany({ include: { plan: true, healthPlan: true, facility: true }, orderBy: { name: "asc" } });
      return {
        header: ["Enrollee number", "Enrollment number", "Source", "Name", "Gender", "Date of birth", "Marital status", "Phone", "Email", "Address", "LGA", "Next of kin", "Relationship", "Next of kin phone", "Plan", "Primary facility", "Status", "Enrolled", "Expires", "Days to expiry", "Photo"],
        rows: list.map((e) => ({
          id: e.id,
          cells: [
            e.kad, e.enrollmentNumber, e.source, e.name, e.gender, e.dateOfBirth, e.maritalStatus, e.phone, e.email, e.address, e.lga,
            e.kinName, e.kinRelationship, e.kinPhone, e.plan?.name ?? e.healthPlan?.name ?? "", e.facility?.name ?? "",
            enrolleeStatus(e), day(e.enrolledAt), day(e.expiresAt),
            e.expiresAt ? Math.ceil((e.expiresAt.getTime() - Date.now()) / 86_400_000) : null,
            e.photo ? "Yes" : "No",
          ],
        })),
      };
    },
  },
  facilities: {
    screens: ["facilities"],
    label: "facilities",
    async build() {
      const [list, requested, received, claims] = await Promise.all([
        prisma.facility.findMany({ orderBy: { name: "asc" } }),
        prisma.codeRequest.groupBy({ by: ["refFacilityId"], _count: { _all: true } }),
        prisma.codeRequest.groupBy({ by: ["recvFacilityId"], _count: { _all: true } }),
        prisma.claim.groupBy({ by: ["facilityId"], _count: { _all: true }, _sum: { amount: true } }),
      ]);
      return {
        header: ["Code", "Facility", "Tier", "LGA", "Phone", "Services", "Affiliation", "Codes requested", "Codes received", "Claims submitted", "Claimed (NGN)"],
        rows: list.map((f) => {
          const c = claims.find((x) => x.facilityId === f.id);
          return {
            id: f.id,
            cells: [
              f.code, f.name, f.tier, f.lga, f.phone, f.services, f.status,
              requested.find((x) => x.refFacilityId === f.id)?._count._all ?? 0,
              received.find((x) => x.recvFacilityId === f.id)?._count._all ?? 0,
              c?._count._all ?? 0, c?._sum.amount ?? 0,
            ],
          };
        }),
      };
    },
  },
  users: {
    screens: ["hr"],
    label: "users",
    async build() {
      const [list, facility] = await Promise.all([prisma.user.findMany({ orderBy: { id: "asc" } }), names()]);
      return {
        header: ["Staff ID", "Name", "Email", "Role", "Department", "Facility", "Status"],
        // Never anything about passwords.
        rows: list.map((u) => ({
          id: u.id,
          cells: [u.id, u.name, u.email, ROLE_LABEL[u.role as ConsoleRole] ?? u.role, u.dept, u.facilityId ? (facility.get(u.facilityId) ?? "") : "", u.status],
        })),
      };
    },
  },
  activities: {
    screens: ["activities"],
    label: "activities",
    async build() {
      const list = await prisma.activity.findMany({ include: { files: true }, orderBy: { date: "desc" } });
      return {
        header: ["Reference", "Date", "Title", "Type", "Location", "Description", "Reports", "Images", "Registered by"],
        rows: list.map((a) => ({
          id: a.id,
          cells: [a.id, day(a.date), a.title, a.category, a.location, a.description, a.files.filter((f) => f.kind === "report").map((f) => f.name).join("; "), a.files.filter((f) => f.kind === "image").length, a.createdBy],
        })),
      };
    },
  },
  investigations: {
    screens: ["investigation-prices"],
    label: "investigation-prices",
    async build() {
      const list = await prisma.investigation.findMany({ orderBy: { sortOrder: "asc" } });
      return {
        header: ["ID", "Category", "Service", "Baseline price (NGN)", "Approved price (NGN)"],
        rows: list.map((i) => ({ id: i.id, cells: [i.id, i.category, i.service, i.baseline, i.approved] })),
      };
    },
  },
  deliveries: {
    screens: ["notifications"],
    label: "message-deliveries",
    async build() {
      const list = await prisma.delivery.findMany({ orderBy: { time: "desc" } });
      return {
        header: ["Time", "To", "Channel", "Template", "Status"],
        rows: list.map((d) => ({ id: String(d.id), cells: [moment(d.time), d.to, d.channel, d.template, d.status] })),
      };
    },
  },
  access: {
    screens: ["access"],
    label: "page-access",
    async build() {
      const list = await prisma.user.findMany({ orderBy: { id: "asc" } });
      return {
        header: ["Staff ID", "Name", "Email", "Role", "Status", "Customised", ...SCREENS],
        rows: list.map((u) => {
          const pages = effectiveScreens(u);
          return {
            id: u.id,
            cells: [
              u.id, u.name, u.email, ROLE_LABEL[u.role as ConsoleRole] ?? u.role, u.status,
              parseOverride(u.accessOverride) ? "Yes" : "No",
              ...SCREENS.map((s) => (pages.includes(s) ? "Yes" : "")),
            ],
          };
        }),
      };
    },
  },
  reviewers: {
    screens: ["dashboard"],
    label: "medical-officer-performance",
    async build(_user, params) {
      const { payLoad } = await analyticsController.reviewers(params);
      return {
        header: ["Officer", "Role", "Codes decided", "Codes approved", "Codes rejected", "Approval rate %", "Average hours to decide", "Average review hours", "Decided within 24h %", "Claims decided", "Claims average hours to decide"],
        rows: payLoad.map((p) => ({
          id: p.id,
          cells: [p.name, p.title, p.codes.decided, p.codes.approved, p.codes.rejected, p.codes.approvalRate, p.codes.turnaround.avgHours, p.codes.reviewTime.avgHours, p.codes.within24hRate, p.claims.decided, p.claims.turnaround.avgHours],
        })),
      };
    },
  },
};
