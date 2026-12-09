/**
 * Review API Client — Phase 7
 *
 * Teacher review and approval workflow.
 *
 * IMPORTANT: AI-generated marks are provisional.
 * Only teacher-approved marks can become official results.
 */
import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export type ReviewStatus =
  | "PENDING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_REVISION";

export type ReviewActionType =
  | "CREATED"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_REVISION"
  | "MARK_EDITED"
  | "COMMENT_ADDED"
  | "REOPENED";

export interface ReviewAiScore {
  similarityScore: number;
  rationale: string | null;
  modelUsed: string;
  studentText: string;
  referenceText: string;
}

export interface ReviewCriterionMark {
  id: string;
  criterionId: string | null;
  criterionText: string;
  criterionOrder: number;
  maxMarks: number;
  aiAwardedMarks: number;
  approvedMarks: number;
  teacherNote: string | null;
  aiScore: ReviewAiScore | null;
}

export interface ReviewQuestion {
  questionId: string;
  questionNumber: number;
  questionText: string;
  totalMaxMarks: number;
  totalAiMarks: number;
  totalApprovedMarks: number;
  criteria: ReviewCriterionMark[];
}

export interface ReviewOcrPage {
  id: string;
  pageNumber: number;
  ocrResult: {
    rawText: string;
    confidence: number;
    ocrEngine: string;
    languageDetected: string | null;
  } | null;
}

export interface ReviewAction {
  id: string;
  actionType: ReviewActionType;
  note: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; role: string };
}

export interface ReviewDetail {
  id: string;
  status: ReviewStatus;
  totalAiMarks: number;
  totalApprovedMarks: number | null;
  teacherComment: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedBy: { id: string; fullName: string; email: string } | null;
  exam: { id: string; title: string; language: string; maxMarks: string | number; academicYear: string };
  student: { id: string; fullName: string; email: string };
  answerSheetId: string;
  uploadStatus: string;
  evaluationStatus: string;
  pages: ReviewOcrPage[];
  questions: ReviewQuestion[];
  actions: ReviewAction[];
  reviewDisclaimer: string;
}

export interface ReviewSummary {
  id: string;
  status: ReviewStatus;
  totalAiMarks: number;
  totalApprovedMarks: number | null;
  reviewedAt: string | null;
  createdAt: string;
  reviewedBy: { id: string; fullName: string } | null;
  exam: { id: string; title: string; academicYear: string };
  student: { id: string; fullName: string; email: string };
  answerSheetId: string;
}

export interface PaginatedReviews {
  reviews: ReviewSummary[];
  total: number;
  page: number;
  totalPages: number;
}

export interface ListReviewsParams {
  page?: number;
  limit?: number;
  status?: ReviewStatus;
  examId?: string;
}

export interface CriterionOverride {
  reviewedCriterionMarkId: string;
  approvedMarks: number;
  teacherNote?: string;
}

// ─── API functions ────────────────────────────────────────────────────────────

/** Create a review from a completed evaluation. Idempotent. */
export async function createReview(
  answerSheetId: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.post<ApiResponse<ReviewDetail>>("/api/reviews", {
    answerSheetId,
  });
  return res.data;
}

/** List reviews with optional filters. */
export async function listReviews(
  params?: ListReviewsParams
): Promise<ApiResponse<PaginatedReviews>> {
  const res = await apiClient.get<ApiResponse<PaginatedReviews>>("/api/reviews", {
    params,
  });
  return res.data;
}

/** Get full review detail by review ID. */
export async function getReview(
  reviewId: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.get<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}`
  );
  return res.data;
}

/** Get review by answer sheet ID (convenience). */
export async function getReviewBySheet(
  answerSheetId: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.get<ApiResponse<ReviewDetail>>(
    `/api/answer-sheets/${answerSheetId}/review`
  );
  return res.data;
}

/** Approve a review with optional criterion mark overrides. */
export async function approveReview(
  reviewId: string,
  teacherComment?: string,
  criterionOverrides?: CriterionOverride[]
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.patch<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/approve`,
    { teacherComment, criterionOverrides }
  );
  return res.data;
}

/** Reject a review with a mandatory reason. */
export async function rejectReview(
  reviewId: string,
  rejectionReason: string,
  teacherComment?: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.patch<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/reject`,
    { rejectionReason, teacherComment }
  );
  return res.data;
}

/** Request revision (sends back for re-evaluation). */
export async function requestRevision(
  reviewId: string,
  teacherComment: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.patch<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/request-revision`,
    { teacherComment }
  );
  return res.data;
}

/** Edit a single criterion mark. */
export async function editCriterionMark(
  reviewId: string,
  markId: string,
  approvedMarks: number,
  teacherNote?: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.patch<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/marks/${markId}`,
    { approvedMarks, teacherNote }
  );
  return res.data;
}

/** Add a comment to a review without changing its status. */
export async function addComment(
  reviewId: string,
  comment: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.post<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/comment`,
    { comment }
  );
  return res.data;
}

/** Reopen a closed review (admin only). */
export async function reopenReview(
  reviewId: string,
  note?: string
): Promise<ApiResponse<ReviewDetail>> {
  const res = await apiClient.post<ApiResponse<ReviewDetail>>(
    `/api/reviews/${reviewId}/reopen`,
    { note }
  );
  return res.data;
}

// ─── Display helpers ──────────────────────────────────────────────────────────

export const REVIEW_STATUS_COLORS: Record<ReviewStatus, string> = {
  PENDING_REVIEW: "bg-yellow-100 text-yellow-800 border-yellow-200",
  APPROVED:       "bg-green-100 text-green-800 border-green-200",
  REJECTED:       "bg-red-100 text-red-800 border-red-200",
  NEEDS_REVISION: "bg-orange-100 text-orange-800 border-orange-200",
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  PENDING_REVIEW: "Pending Review",
  APPROVED:       "Approved",
  REJECTED:       "Rejected",
  NEEDS_REVISION: "Needs Revision",
};

export const ACTION_LABELS: Record<ReviewActionType, string> = {
  CREATED:        "Review created",
  APPROVED:       "Approved",
  REJECTED:       "Rejected",
  NEEDS_REVISION: "Revision requested",
  MARK_EDITED:    "Mark edited",
  COMMENT_ADDED:  "Comment added",
  REOPENED:       "Reopened",
};

export function marksColor(approved: number, max: number): string {
  if (max === 0) return "text-gray-500";
  const pct = approved / max;
  if (pct >= 0.8) return "text-green-700 font-semibold";
  if (pct >= 0.5) return "text-yellow-700 font-semibold";
  return "text-red-600 font-semibold";
}
