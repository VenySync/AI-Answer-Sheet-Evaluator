import { z } from "zod";

export const createQuestionSchema = z.object({
  questionNumber: z
    .number()
    .int("Question number must be a whole number.")
    .min(1, "Question number must be at least 1."),
  questionText: z.string().min(1, "Question text is required."),
  questionType: z
    .enum(["SHORT_ANSWER", "LONG_ANSWER", "ESSAY", "STRUCTURED"])
    .default("SHORT_ANSWER"),
  marks: z
    .number()
    .positive("Marks must be positive.")
    .max(1000, "Marks cannot exceed 1000."),
  instructions: z.string().optional(),
});

export const updateQuestionSchema = z.object({
  questionNumber: z.number().int().min(1).optional(),
  questionText: z.string().min(1).optional(),
  questionType: z
    .enum(["SHORT_ANSWER", "LONG_ANSWER", "ESSAY", "STRUCTURED"])
    .optional(),
  marks: z.number().positive().max(1000).optional(),
  instructions: z.string().optional().nullable(),
});

export const createSubQuestionSchema = z.object({
  subNumber: z
    .string()
    .min(1, "Sub-number is required.")
    .max(10, "Sub-number must be at most 10 characters."),
  text: z.string().min(1, "Sub-question text is required."),
  marks: z
    .number()
    .positive("Marks must be positive.")
    .max(1000, "Marks cannot exceed 1000."),
});

export const updateSubQuestionSchema = z.object({
  subNumber: z.string().min(1).max(10).optional(),
  text: z.string().min(1).optional(),
  marks: z.number().positive().max(1000).optional(),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;
export type CreateSubQuestionInput = z.infer<typeof createSubQuestionSchema>;
export type UpdateSubQuestionInput = z.infer<typeof updateSubQuestionSchema>;
