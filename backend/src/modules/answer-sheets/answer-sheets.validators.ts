import { z } from "zod";

/** Allowed MIME types — validated against actual file magic bytes, not just headers. */
export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
] as const;

export const ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png"] as const;

export const listAnswerSheetsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  examId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  uploadStatus: z
    .enum(["PENDING", "PROCESSING", "PROCESSED", "FAILED"])
    .optional(),
});

export type ListAnswerSheetsQuery = z.infer<typeof listAnswerSheetsQuerySchema>;
