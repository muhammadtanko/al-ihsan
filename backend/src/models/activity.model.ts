import { z } from "zod";

const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null);

export const newActivitySchema = z.object({
  title: z.string().trim().min(1, "Give the activity a title").max(160, "Keep the title under 160 characters"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date of the activity")
    .transform((v) => new Date(`${v}T00:00:00.000Z`))
    .refine((d) => !Number.isNaN(d.getTime()), "Choose the date of the activity"),
  category: optional,
  location: optional,
  description: optional,
});
