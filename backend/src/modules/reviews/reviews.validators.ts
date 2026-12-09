/**
 * Reviews Validators — Phase 7
 */
import { z } from "zod";

// --- Create review (from completed evaluation) ------------------------------

export const CreateReviewBodySchema = z.object({
  answerSheetId: z.string().uuid(),
});

// --- Approve review ---------------------------------------------------------

const CriterionMarkOverrideSchema = z.object({
  reviewedCriterionMarkId: z.string().uuid(),
  approvedMarks: z.number().min(0),
  teacherNote: z.string().max(1000).optional(),
});

export const ApproveReviewBodySchema = z.object({
  teacherComment: z.string().max(2000).optional(),
  criterionOverrides: z.array(CriterionMarkOverrideSchema).optional(),
});

// --- Reject review ----------------------------------------------------------

export const RejectReviewBodySchema = z.object({
  rejectionReason: z.string().min(1, "Rejection reason is required.").max(2000),
  teacherComment: z.string().max(2000).optional(),
});

// --- Request revision -------------------------------------------------------

export const RequestRevisionBodySchema = z.object({
  teacherComment: z.string().min(1, "A comment is required when requesting revision.").max(2000),
});

// --- Add comment ------------------------------------------------------------

export const AddCommentBodySchema = z.object({
  comment: z.string().min(1).max(2000),
});

// --- Edit criterion mark ----------------------------------------------------

export const EditCriterionMarkBodySchema = z.object({
  approvedMarks: z.number().min(0),
  teacherNote: z.string().max(1000).optional(),
});

// --- List query -------------------------------------------------------------

export const ListReviewsQuerySchema = z.object({
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["PENDING_REVIEW", "APPROVED", "REJECTED", "NEEDS_REVISION"]).optional(),
  examId: z.string().uuid().optional(),
});

export type CreateReviewBody      = z.infer<typeof CreateReviewBodySchema>;
export type ApproveReviewBody     = z.infer<typeof ApproveReviewBodySchema>;
export type RejectReviewBody      = z.infer<typeof RejectReviewBodySchema>;
export type RequestRevisionBody   = z.infer<typeof RequestRevisionBodySchema>;
export type AddCommentBody        = z.infer<typeof AddCommentBodySchema>;
export type EditCriterionMarkBody = z.infer<typeof EditCriterionMarkBodySchema>;
export type ListReviewsQuery      = z.infer<typeof ListReviewsQuerySchema>;
