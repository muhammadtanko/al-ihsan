import { z } from "zod";

export const newRequestSchema = z.object({
  name: z.string().trim().min(1, "Enrollee name is required"),
  kad: z.string().trim().min(1, "Enrollee number is required"),
  phone: z.string().trim().optional(),
  dx: z.string().trim().min(1, "Diagnosis is required"),
  clinicalInvestigation: z
    .string()
    .trim()
    .max(2000, "Keep the clinical investigation under 2000 characters")
    .optional()
    .transform((v) => v || null),
  // The investigations requested: each from the price list (`investigationId`) or typed by hand (`name`).
  items: z
    .array(
      z
        .object({ investigationId: z.string().trim().min(1).optional(), name: z.string().trim().min(1).optional() })
        .refine((i) => i.investigationId || i.name, { message: "Each investigation needs a name or a price-list entry" }),
    )
    .min(1, "Add at least one investigation")
    .max(30, "A request can list at most 30 investigations")
    .optional(),
  // A single investigation as free text — the short form of `items`.
  proc: z.string().trim().min(1).optional(),
  planId: z.string().min(1),
  refId: z.string().min(1),
  recvId: z.string().min(1),
}).refine((r) => r.items || r.proc, { message: "Add at least one investigation", path: ["items"] });

export const rejectSchema = z.object({
  reason: z.string().trim().optional(),
});

// Approving a request: leave `items` out to approve everything, or give a decision for every item.
export const approveRequestSchema = z.object({
  items: z
    .array(z.object({ id: z.string().min(1), approved: z.boolean(), reason: z.string().trim().optional() }))
    .optional(),
});

// Rejecting a whole request, optionally with a reason per item.
export const rejectRequestSchema = rejectSchema.extend({
  items: z.array(z.object({ id: z.string().min(1), reason: z.string().trim().optional() })).optional(),
});

// A facility asks for rejected investigations to be looked at again, with more clinical notes.
export const reconsiderRequestSchema = z.object({
  itemIds: z.array(z.string().min(1)).min(1, "Choose the investigations to be reconsidered").max(30),
  notes: z.string().trim().min(10, "Add the clinical notes that support it (at least a sentence)").max(2000, "Keep the notes under 2000 characters"),
});

// A medical officer decides each investigation that was sent back.
export const decideReconsiderationSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        decision: z.enum(["approve", "reject"]),
        final: z.boolean().optional(), // with a rejection: it can't be sent back again
        comment: z.string().trim().max(1000).optional(),
      }),
    )
    .min(1, "Decide at least one investigation"),
});
