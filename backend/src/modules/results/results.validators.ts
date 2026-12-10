/**
 * Results Validators — Phase 8
 */
import { z } from "zod";

// --- Publish ----------------------------------------------------------------

export const PublishResultBodySchema = z.object({
  studentFeedback: z.string().max(5000).optional(),
  grade: z.string().max(20).optional(),
});

// --- Withdraw ---------------------------------------------------------------

export const WithdrawResultBodySchema = z.object({
  withdrawReason: z.string().min(1, "Withdrawal reason is required.").max(2000),
});

// --- Add/update feedback ----------------------------------------------------

export const UpdateFeedbackBodySchema = z.object({
  studentFeedback: z.string().max(5000),
});

// --- List query (student) ---------------------------------------------------

export const StudentResultsQuerySchema = z.object({
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(20),
  examId: z.string().uuid().optional(),
  search: z.string().max(200).optional(),
});

// --- List query (teacher/admin) ---------------------------------------------

export const PendingPublicationQuerySchema = z.object({
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(20),
  examId: z.string().uuid().optional(),
});

export type PublishResultBody        = z.infer<typeof PublishResultBodySchema>;
export type WithdrawResultBody       = z.infer<typeof WithdrawResultBodySchema>;
export type UpdateFeedbackBody       = z.infer<typeof UpdateFeedbackBodySchema>;
export type StudentResultsQuery      = z.infer<typeof StudentResultsQuerySchema>;
export type PendingPublicationQuery  = z.infer<typeof PendingPublicationQuerySchema>;
