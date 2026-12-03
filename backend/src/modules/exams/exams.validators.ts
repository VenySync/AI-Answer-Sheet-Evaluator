import { z } from "zod";

export const createExamSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters.").max(255),
  description: z.string().max(2000).optional(),
  subjectId: z.string().uuid("Invalid subject ID."),
  academicYear: z
    .string()
    .min(4, "Academic year is required.")
    .max(20)
    .regex(/^\d{4}(-\d{4})?$/, "Academic year must be in format YYYY or YYYY-YYYY."),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).default("ENGLISH"),
  durationMinutes: z
    .number()
    .int("Duration must be a whole number.")
    .min(1, "Duration must be at least 1 minute.")
    .max(600, "Duration cannot exceed 600 minutes."),
  startDate: z.string().datetime().optional().nullable(),
  endDate: z.string().datetime().optional().nullable(),
  maxMarks: z
    .number()
    .positive("Max marks must be positive.")
    .max(1000, "Max marks cannot exceed 1000."),
  passMarks: z
    .number()
    .positive("Pass marks must be positive.")
    .max(1000, "Pass marks cannot exceed 1000."),
}).refine(
  (d) => d.passMarks <= d.maxMarks,
  { message: "Pass marks cannot exceed max marks.", path: ["passMarks"] }
).refine(
  (d) => !d.startDate || !d.endDate || new Date(d.endDate) > new Date(d.startDate),
  { message: "End date must be after start date.", path: ["endDate"] }
);

export const updateExamSchema = z.object({
  title: z.string().min(2).max(255).optional(),
  description: z.string().max(2000).optional().nullable(),
  subjectId: z.string().uuid().optional(),
  academicYear: z
    .string()
    .min(4)
    .max(20)
    .regex(/^\d{4}(-\d{4})?$/)
    .optional(),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).optional(),
  durationMinutes: z.number().int().min(1).max(600).optional(),
  startDate: z.string().datetime().optional().nullable(),
  endDate: z.string().datetime().optional().nullable(),
  maxMarks: z.number().positive().max(1000).optional(),
  passMarks: z.number().positive().max(1000).optional(),
});

export const listExamsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: z.enum(["DRAFT", "PUBLISHED", "COMPLETED", "ARCHIVED"]).optional(),
  subjectId: z.string().uuid().optional(),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).optional(),
  search: z.string().optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type UpdateExamInput = z.infer<typeof updateExamSchema>;
export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
