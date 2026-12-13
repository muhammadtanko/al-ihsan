import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

// Multipart form: `claimIds` arrives as a JSON string next to the proof files.
export const recordPaymentSchema = z.object({
  facilityId: z.string().trim().min(1, "Choose the facility being paid"),
  claimIds: z.preprocess(
    (v) => (typeof v === "string" ? JSON.parse(v) : v),
    z.array(z.string().min(1)).min(1, "Choose at least one claim to pay").max(500),
  ),
  // The total the person saw; refused if the claims no longer add up to it.
  expectedTotal: z.coerce.number().int().positive("The payment must be more than zero"),
  reference: text(120),
  note: text(500),
});

export const paymentHistoryQuerySchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    facilityId: z.string().trim().min(1).optional(),
  })
  .refine((q) => !q.from || !q.to || q.from < q.to, { message: "`from` must be before `to`", path: ["from"] });
