// What facilities are owed (approved claims not yet paid) and what has been paid.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";

export interface DueClaim {
  id: string;
  name: string;
  kad: string;
  services: string;
  amount: number;
  linked: string;
  approvedAt: string | null;
  approvedBy: string | null;
}

export interface DueFacility {
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  claimCount: number;
  amount: number;
  oldestApprovedAt: string | null;
  claims: DueClaim[];
}

export interface DuePayments {
  facilities: DueFacility[];
  totals: { facilities: number; claims: number; amount: number };
}

export interface PaymentRecord {
  id: string;
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  amount: number;
  claimCount: number;
  claimIds: string[];
  reference: string | null;
  note: string | null;
  paidBy: string;
  paidAt: string;
}

export interface PaymentHistory {
  rows: PaymentRecord[];
  totals: { count: number; amount: number };
}

// Both sit under ["console", "report"], which every claim approval and payment refreshes.
export function usePaymentsDue() {
  const { screens } = useConsoleAuth();
  return useQuery({
    queryKey: ["console", "report", "payments-due"],
    queryFn: () => http.get<DuePayments>("/payment/due"),
    enabled: screens.includes("payments"),
  });
}

export function usePaymentHistory(filters: { from?: string; to?: string; facilityId?: string }) {
  const { screens } = useConsoleAuth();
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  return useQuery({
    queryKey: ["console", "report", "payment-history", params],
    queryFn: () => http.get<PaymentHistory>(`/payment/history${params ? `?${params}` : ""}`),
    enabled: screens.includes("payments"),
    placeholderData: keepPreviousData,
  });
}

export interface RecordPayment {
  facilityId: string;
  claimIds: string[];
  expectedTotal: number;
  reference: string;
  note: string;
  proofs: File[];
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ proofs, claimIds, ...fields }: RecordPayment) => {
      const form = new FormData();
      Object.entries(fields).forEach(([k, v]) => form.set(k, String(v)));
      form.set("claimIds", JSON.stringify(claimIds));
      proofs.forEach((f) => form.append("proofs", f));
      return http.upload<PaymentRecord>("/payment", form);
    },
    onSuccess: () =>
      Promise.all(["report", "claims", "transactions", "dashboard"].map((k) => qc.invalidateQueries({ queryKey: ["console", k] }))),
  });
}
