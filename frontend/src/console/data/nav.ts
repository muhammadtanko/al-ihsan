import type { ScreenId } from "../types";

export const NAV_DEFS: [n: string, id: ScreenId, label: string][] = [
  ["01", "dashboard", "Dashboard"],
  ["02", "requests", "Pre Authorisation Code Requests"],
  ["03", "queue", "Review Queue"],
  ["04", "claims", "Claims"],
  ["05", "enrollees", "Enrollees"],
  ["06", "facilities", "Facilities"],
  ["07", "transactions", "Transactions"],
  ["08", "hr", "HR / Staff"],
  ["09", "notifications", "Notifications"],
  ["10", "facility-portal", "Submit Claims"],
  ["11", "investigation-prices", "Investigation Prices"],
  ["12", "access", "Access Control"],
  ["13", "approved-claims", "Approved Claims"],
  ["14", "audit", "Audit Log"],
  ["15", "activities", "Activities"],
  ["16", "reports", "Reports"],
];

export const NAV_GROUP_DEFS: [key: string, label: string, ids: ScreenId[]][] = [
  ["admin", "Admin", ["dashboard", "reports", "approved-claims", "audit", "activities", "facilities", "transactions", "hr", "notifications", "investigation-prices", "access"]],
  ["desk", "Desk", ["requests", "enrollees"]],
  ["medical", "Medical", ["queue", "claims"]],
  ["facility", "Facility", ["facility-portal"]],
];
