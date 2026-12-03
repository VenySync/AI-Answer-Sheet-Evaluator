import { z } from "zod";

export const createMarkingSchemeSchema = z.object({
  description: z.string().max(2000).optional(),
  totalMarks: z
    .number()
    .positive("Total marks must be positive.")
    .max(1000, "Total marks cannot exceed 1000."),
});

export const updateMarkingSchemeSchema = z.object({
  description: z.string().max(2000).optional().nullable(),
  totalMarks: z.number().positive().max(1000).optional(),
});

export const createCriterionSchema = z.object({
  criterionText: z.string().min(1, "Criterion text is required."),
  description: z.string().max(2000).optional(),
  marks: z
    .number()
    .positive("Marks must be positive.")
    .max(1000, "Marks cannot exceed 1000."),
  order: z.number().int("Order must be a whole number.").min(1),
});

export const updateCriterionSchema = z.object({
  criterionText: z.string().min(1).optional(),
  description: z.string().max(2000).optional().nullable(),
  marks: z.number().positive().max(1000).optional(),
  order: z.number().int().min(1).optional(),
});

export type CreateMarkingSchemeInput = z.infer<typeof createMarkingSchemeSchema>;
export type UpdateMarkingSchemeInput = z.infer<typeof updateMarkingSchemeSchema>;
export type CreateCriterionInput = z.infer<typeof createCriterionSchema>;
export type UpdateCriterionInput = z.infer<typeof updateCriterionSchema>;
