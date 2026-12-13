// Stand-alone queries for single screens (the main lists live in ConsoleDataContext).

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { toDashboard, type DashboardDto } from "./mappers";
import type {
  ApprovedCode,
  ApprovedClaimsReport,
  TransactionsReport,
  AuditOptions,
  AuditPage,
  DashboardStats,
  FacilityCodes,
  ReviewerKpis,
  ReviewerRow,
  UserCodes,
} from "../types";

// Management dashboard numbers, computed on the server.
export function useDashboard(): { stats: DashboardStats | null; isLoading: boolean; error: Error | null } {
  const { screens } = useConsoleAuth();
  const q = useQuery({
    queryKey: ["console", "dashboard"],
    queryFn: async () => toDashboard(await http.get<DashboardDto>("/analytics/dashboard")),
    enabled: screens.includes("dashboard"),
  });
  return { stats: q.data ?? null, isLoading: q.isLoading, error: q.error };
}

// Approved authorisation codes a facility account can link to a claim — the
// requests where its facility is the receiving one. Re-read each time the portal opens.
export function useApprovedCodes(): { codes: ApprovedCode[]; isLoading: boolean; error: Error | null } {
  const { user } = useConsoleAuth();
  const enabled = user?.role === "facility";
  const q = useQuery({
    queryKey: ["console", "codes"],
    queryFn: () => http.get<ApprovedCode[]>("/request/codes"),
    enabled,
  });
  return { codes: q.data ?? [], isLoading: enabled && q.isLoading, error: q.error };
}

export interface ApprovedClaimsFilters {
  from?: string; // ISO, inclusive
  to?: string; // ISO, exclusive
  facilityId?: string;
  status?: "Approved" | "Paid";
  q?: string;
}

export function approvedClaimsQuery(filters: ApprovedClaimsFilters, format?: "csv" | "pdf"): string {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.facilityId) params.set("facilityId", filters.facilityId);
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (format) params.set("format", format);
  const qs = params.toString();
  return `/report/approved-claims${qs ? `?${qs}` : ""}`;
}

// Every claim a medical officer has approved (paid or not) in the window, with totals.
export function useApprovedClaimsReport(filters: ApprovedClaimsFilters) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "report", "approved-claims", filters],
    queryFn: () => http.get<ApprovedClaimsReport>(approvedClaimsQuery(filters)),
    enabled: screens.includes("approved-claims"),
    placeholderData: keepPreviousData, // keep the old numbers on screen while the next window loads
  });
}

export interface TransactionsFilters {
  from?: string; // ISO, inclusive
  to?: string; // ISO, exclusive
  direction?: "incoming" | "outgoing";
  status?: "Pending" | "Confirmed" | "Failed";
  q?: string;
}

export function transactionsQuery(filters: TransactionsFilters, format?: "csv" | "pdf"): string {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.direction) params.set("direction", filters.direction);
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (format) params.set("format", format);
  const qs = params.toString();
  return `/report/transactions${qs ? `?${qs}` : ""}`;
}

// Money in against money out for a window, with the entries behind the totals.
export function useTransactionsReport(filters: TransactionsFilters) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "report", "transactions", filters],
    queryFn: () => http.get<TransactionsReport>(transactionsQuery(filters)),
    enabled: screens.includes("transactions"),
    placeholderData: keepPreviousData,
  });
}

// A medical officer's decisions and timings (loaded when their info window opens).
export function useUserKpi(userId: string | null) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "user-kpi", userId],
    queryFn: () => http.get<ReviewerKpis>(`/user/${userId}/kpi`),
    enabled: !!userId && screens.includes("hr"),
  });
}

// Every medical officer side by side, for the dashboard.
export function useReviewerKpis(window: { from?: string; to?: string } = {}) {
  const { screens } = useConsoleAuth();
  const query = new URLSearchParams(Object.entries(window).filter(([, v]) => v) as [string, string][]).toString();
  return useQuery({
    queryKey: ["console", "reviewer-kpis", query],
    queryFn: () => http.get<ReviewerRow[]>(`/analytics/reviewers${query ? `?${query}` : ""}`),
    enabled: screens.includes("dashboard"),
    placeholderData: keepPreviousData,
  });
}

// The approved and rejected codes tied to one person / one facility (loaded when their info window opens).
export function useUserCodes(userId: string | null) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "user-codes", userId],
    queryFn: () => http.get<UserCodes>(`/user/${userId}/codes`),
    enabled: !!userId && screens.includes("hr"),
  });
}

export function useFacilityCodes(facilityId: string | null) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "facility-codes", facilityId],
    queryFn: () => http.get<FacilityCodes>(`/facility/${facilityId}/codes`),
    enabled: !!facilityId && screens.includes("facilities"),
  });
}

export interface AuditFilters {
  from?: string; // ISO, inclusive
  to?: string; // ISO, exclusive
  actorId?: string;
  entityType?: string;
  action?: string;
  entityId?: string;
  q?: string;
}

export function auditQuery(filters: AuditFilters, extra: Record<string, string | number> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return `/audit${qs ? `?${qs}` : ""}`;
}

// One page of the audit trail (newest first) matching the filters.
export function useAuditLog(filters: AuditFilters, page: number) {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "audit", filters, page],
    queryFn: () => http.get<AuditPage>(auditQuery(filters, { page, pageSize: 50 })),
    enabled: screens.includes("audit"),
    placeholderData: keepPreviousData,
  });
}

// The people, areas and actions that appear in the trail — what the filter dropdowns offer.
export function useAuditOptions() {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "audit-options"],
    queryFn: () => http.get<AuditOptions>("/audit/options"),
    enabled: screens.includes("audit"),
  });
}

// Is this enrollee number on file here? Checked as the person types (after a short pause).
// When it is, `enrollee` has the details the forms fill in. `state` is "idle" with nothing
// typed, "checking" while the answer is pending, then "found" or "notfound".
export interface EnrolleeMatch {
  kad: string;
  name: string;
  phone: string | null;
  planId: string | null; // their KADCHMA plan, if they hold one
  planName: string;
  status: string;
}

export function useEnrolleeLookup(kad: string): { state: "idle" | "checking" | "found" | "notfound"; enrollee: EnrolleeMatch | null } {
  const { screens } = useConsoleAuth();
  const [debounced, setDebounced] = useState(kad.trim());
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(kad.trim()), 350);
    return () => window.clearTimeout(t);
  }, [kad]);

  const allowed = screens.includes("enrollees") || screens.includes("requests") || screens.includes("facility-portal");
  const q = useQuery({
    queryKey: ["console", "enrollee-lookup", debounced],
    queryFn: () => http.get<{ verified: boolean; enrollee: EnrolleeMatch | null }>(`/enrollee/verify/${encodeURIComponent(debounced)}`),
    enabled: allowed && debounced.length > 0,
    staleTime: 30_000,
  });
  if (!allowed || !kad.trim()) return { state: "idle", enrollee: null };
  if (debounced === kad.trim() && q.isError) return { state: "idle", enrollee: null }; // couldn't check — fill in by hand
  if (debounced !== kad.trim() || q.isLoading || !q.data) return { state: "checking", enrollee: null };
  return q.data.enrollee ? { state: "found", enrollee: q.data.enrollee } : { state: "notfound", enrollee: null };
}
