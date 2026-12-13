import {
  BarChart3, Bell, Building2, CalendarDays, CheckCircle2, ClipboardList, FolderOpen, KeyRound,
  LayoutDashboard, ListChecks, Receipt, ScrollText, Send, Tag, Tags, UserCog, Users, Wallet, ArrowLeftRight,
  type LucideIcon,
} from "lucide-react";
import type { ScreenId } from "../types";

// One icon per page, so the menu can be read at a glance (and still works collapsed to icons only).
export const NAV_ICONS: Record<ScreenId, LucideIcon> = {
  dashboard: LayoutDashboard,
  requests: ClipboardList,
  queue: ListChecks,
  claims: Receipt,
  enrollees: Users,
  facilities: Building2,
  transactions: ArrowLeftRight,
  hr: UserCog,
  notifications: Bell,
  "facility-portal": Send,
  "investigation-prices": Tags,
  access: KeyRound,
  "approved-claims": CheckCircle2,
  audit: ScrollText,
  activities: CalendarDays,
  reports: BarChart3,
  "price-list": Tag,
  payments: Wallet,
  documents: FolderOpen,
};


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
  ["17", "price-list", "Price List"],
  ["18", "payments", "Payments"],
  ["19", "documents", "Documents"],
];

export const NAV_GROUP_DEFS: [key: string, label: string, ids: ScreenId[]][] = [
  ["admin", "Admin", ["dashboard", "reports", "approved-claims", "audit", "activities", "facilities", "transactions", "payments", "hr", "documents", "notifications", "investigation-prices", "access"]],
  ["desk", "Desk", ["requests", "enrollees"]],
  ["medical", "Medical", ["queue", "claims"]],
  ["facility", "Facility", ["facility-portal", "price-list"]],
];
