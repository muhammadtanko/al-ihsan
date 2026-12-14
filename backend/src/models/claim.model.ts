import { z } from "zod";

const positiveInt = z.coerce.number().int().positive();

// Sent as JSON, or as multipart/form-data where `investigations` is a JSON string.
export const newClaimSchema = z.object({
  name: z.string().trim().min(1, "Enrollee name is required"),
  kad: z.string().trim().min(1, "Enrollee number is required"),
  // A claim is always raised against an approved authorisation code.
  linked: z.string().trim().min(1, "Choose the approved authorisation code this claim is for"),
  // Name of a document when no file is uploaded (the prototype's text stand-in).
  doc: z.string().trim().optional(),
  investigations: z
    .preprocess(
      (v) => (typeof v === "string" ? JSON.parse(v) : v),
      z
        .array(
          z
            .object({
              // Which approved line on the code: by its item id, or by price-list entry.
              itemId: z.string().min(1).optional(),
              investigationId: z.string().min(1).optional(),
              // Defaults to the KADCHMA approved price; required for items that aren't on the price list.
              amount: positiveInt.optional(),
            })
            .refine((row) => row.itemId || row.investigationId, { message: "Each line needs an investigation" }),
        )
        .min(1, "Add at least one investigation"),
    ),
});

export const setAmountSchema = z.object({ amount: positiveInt });
