// API response -> the shapes the console screens use. The server sends ISO
// timestamps; screens show them as "Aug 1, 08:41" / "Jul 30, 2026".

import { fmtDay, fmtWhen } from "./utils";
import type {
  Claim,
  CodeRequest,
  DashboardStats,
  Delivery,
  Enrollee,
  Transaction,
} from "../types";

export interface TransactionDto extends Omit<Transaction, "date"> {
  date: string;
}

export type RequestDto = Omit<CodeRequest, "createdAt" | "createdIso" | "reviewedAt"> & {
  createdAt: string;
  reviewedAt: string | null;
};

export type ClaimDto = Omit<Claim, "date" | "createdIso" | "reviewedAt"> & {
  date: string;
  reviewedAt: string | null;
};

export type EnrolleeDto = Omit<Enrollee, "enrolled" | "expires" | "transactions"> & {
  transactions: TransactionDto[];
};

export type DeliveryDto = Omit<Delivery, "time" | "timeIso"> & { time: string };

export interface DashboardDto extends Omit<DashboardStats, "enrollees"> {
  enrollees: Omit<DashboardStats["enrollees"], "expiring"> & {
    expiring: { name: string; ref: string; expiresAt: string | null; source: "KADCHMA" | "Website" }[];
  };
}

export const toTransaction = (t: TransactionDto): Transaction => ({ ...t, date: fmtDay(t.date) });

export const toRequest = (r: RequestDto): CodeRequest => ({
  ...r,
  createdIso: r.createdAt,
  createdAt: fmtWhen(r.createdAt),
  reviewedAt: r.reviewedAt ? fmtWhen(r.reviewedAt) : null,
});

export const toClaim = (c: ClaimDto): Claim => ({
  ...c,
  createdIso: c.date,
  date: fmtWhen(c.date),
  reviewedAt: c.reviewedAt ? fmtWhen(c.reviewedAt) : null,
});

export const toEnrollee = (e: EnrolleeDto): Enrollee => ({
  ...e,
  enrolled: fmtDay(e.enrolledAt),
  expires: fmtDay(e.expiresAt),
  transactions: e.transactions.map(toTransaction),
});

export const toDelivery = (d: DeliveryDto): Delivery => ({ ...d, timeIso: d.time, time: fmtWhen(d.time) });

export const toDashboard = (d: DashboardDto): DashboardStats => ({
  ...d,
  enrollees: {
    ...d.enrollees,
    expiring: d.enrollees.expiring.map((e) => ({ name: e.name, ref: e.ref, source: e.source, expires: fmtDay(e.expiresAt) })),
  },
});
