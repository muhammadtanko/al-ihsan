import { z } from "zod";

export const DOCUMENT_CATEGORIES = ["Policy", "Form", "Contract", "Training", "Report", "Other"] as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

// Multipart form: `recipientIds` arrives as a JSON string next to the files.
const recipients = z.preprocess((v) => (typeof v === "string" ? JSON.parse(v) : v), z.array(z.string().min(1)).max(500));

export const newDocumentSchema = z
  .object({
    title: z.string().trim().min(1, "Give the document a title").max(160, "Keep the title under 160 characters"),
    description: text(1000),
    category: z.enum(DOCUMENT_CATEGORIES).default("Other"),
    audience: z.enum(["everyone", "selected"]).default("everyone"),
    recipientIds: recipients.optional().default([]),
  })
  .refine((d) => d.audience === "everyone" || d.recipientIds.length > 0, {
    message: "Choose who this document is for, or share it with all staff",
    path: ["recipientIds"],
  });

// Only what is sent changes; an empty description clears it.
export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1, "Give the document a title").max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(DOCUMENT_CATEGORIES).optional(),
  audience: z.enum(["everyone", "selected"]).optional(),
  recipientIds: recipients.optional(),
});
