import { z } from "zod";

// Filters for the approved-claims report. `from` is inclusive and `to` exclusive,
// both matched against the day the claim was approved.
export const approvedClaimsQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    facilityId: z.string().trim().min(1).optional(),
    status: z.enum(["Approved", "Paid"]).optional(),
    q: z.string().trim().max(100).optional(), // reference, enrollee, number, service or linked code
    format: z.enum(["json", "csv", "pdf"]).default("json"),
  })
  .refine((q) => !q.from || !q.to || q.from < q.to, { message: "`from` must be before `to`", path: ["from"] });

export type ApprovedClaimsQuery = z.infer<typeof approvedClaimsQuerySchema>;

// The monthly summary per facility. `tz` is the viewer's offset from UTC in minutes
// (as Date#getTimezoneOffset gives it), so months break where theirs do.
export const facilitySummaryQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    facilityId: z.string().trim().min(1).optional(),
    tz: z.coerce.number().int().min(-840).max(840).default(-60), // West Africa Time
    format: z.enum(["json", "csv", "pdf"]).default("json"),
  })
  .refine((q) => !q.from || !q.to || q.from < q.to, { message: "`from` must be before `to`", path: ["from"] });

export type FacilitySummaryQuery = z.infer<typeof facilitySummaryQuerySchema>;

// Filters for the transactions report. `from` is inclusive and `to` exclusive,
// matched against the transaction date.
export const transactionsQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    direction: z.enum(["incoming", "outgoing"]).optional(),
    status: z.enum(["Pending", "Confirmed", "Failed"]).optional(),
    q: z.string().trim().max(100).optional(), // reference, counterparty or claim
    format: z.enum(["json", "csv", "pdf"]).default("json"),
  })
  .refine((q) => !q.from || !q.to || q.from < q.to, { message: "`from` must be before `to`", path: ["from"] });

export type TransactionsQuery = z.infer<typeof transactionsQuerySchema>;

// A window of dates, e.g. for officer performance.
export const windowSchema = z
  .object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() })
  .refine((q) => !q.from || !q.to || q.from < q.to, { message: "`from` must be before `to`", path: ["from"] });
