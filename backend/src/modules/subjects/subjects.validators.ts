import { z } from "zod";

export const createSubjectSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters.").max(255),
  code: z
    .string()
    .min(1, "Code is required.")
    .max(50)
    .regex(/^[A-Z0-9_-]+$/i, "Code must contain only letters, numbers, dashes, or underscores."),
  description: z.string().max(1000).optional(),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).default("ENGLISH"),
});

export const updateSubjectSchema = z.object({
  name: z.string().min(2).max(255).optional(),
  code: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/i)
    .optional(),
  description: z.string().max(1000).optional(),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).optional(),
});

export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;
