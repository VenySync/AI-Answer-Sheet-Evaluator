/**
 * Results API Client — Phase 8
 *
 * Student: list and view own published results.
 * Teacher/Admin: manage publication, withdrawal, feedback.
 */
import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export type ResultStatus = "PUBLISHED" | "WITHDRAWN";

export interface PublishedQuestionMark {
  questionId: string;
  questionNumber: number;
  questionText: string;
  approvedMarks: number;
  maxMarks: number;
}

export interface ResultDetail {
  id: string;
  status: ResultStatus;
  exam: { id: string; title: string; language: string; academicYear: string; maxMarks: string | number };
  student?: { id: string; fullName: string; email: string };   // teacher/admin only
  studentId: string;
  approvedMarks: number;
  maxMarks: number;
  percentage: number;
  grade: string | null;
  studentFeedback: string | null;
  publishedAt: string;
  publishedBy?: { id: string; fullName: string };              // teacher/admin only
  withdrawnAt?: string | null;
  withdrawnBy?: { id: string; fullName: string } | null;       // teacher/admin only
  withdrawReason?: string | null;                              // teacher/admin only
  questionMarks: PublishedQuestionMark[];
  reviewId?: string;                                           // teacher/admin only
  createdAt: string;
  updatedAt: string;
}

export interface ResultSummary {
  id: string;
  status: ResultStatus;
  exam: { id: string; title: string; language: string; academicYear: string; maxMarks: string | number };
  approvedMarks: number;
  maxMarks: number;
  percentage: number;
  grade: string | null;
  publishedAt: string;
}

export interface PaginatedStudentResults {
  results: ResultSummary[];
  total: number;
  page: number;
  totalPages: number;
}

export interface PendingPublication {
  reviewId: string;
  status: string;
  totalApprovedMarks: number;
  totalAiMarks: number;
  reviewedAt: string | null;
  reviewedBy: { id: string; fullName: string } | null;
  exam: { id: string; title: string; academicYear: string; language: string; maxMarks: string | number };
  student: { id: string; fullName: string; email: string };
  answerSheetId: string;
}

export interface PaginatedPending {
  pending: PendingPublication[];
  total: number;
  page: number;
  totalPages: number;
}

export interface AllResultSummary {
  id: string;
  status: ResultStatus;
  approvedMarks: number;
  maxMarks: number;
  percentage: number;
  grade: string | null;
  publishedAt: string;
  exam: { id: string; title: string; academicYear: string };
  student: { id: string; fullName: string; email: string };
  publishedBy: { id: string; fullName: string };
}

// ─── Student API calls ────────────────────────────────────────────────────────

export async function listStudentResults(
  params?: { page?: number; limit?: number; examId?: string; search?: string }
): Promise<ApiResponse<PaginatedStudentResults>> {
  const res = await apiClient.get<ApiResponse<PaginatedStudentResults>>(
    "/api/student/results", { params }
  );
  return res.data;
}

export async function getStudentResult(
  resultId: string
): Promise<ApiResponse<ResultDetail>> {
  const res = await apiClient.get<ApiResponse<ResultDetail>>(
    `/api/student/results/${resultId}`
  );
  return res.data;
}

// ─── Teacher/Admin API calls ──────────────────────────────────────────────────

export async function listPendingPublication(
  params?: { page?: number; limit?: number; examId?: string }
): Promise<ApiResponse<PaginatedPending>> {
  const res = await apiClient.get<ApiResponse<PaginatedPending>>(
    "/api/results/pending-publication", { params }
  );
  return res.data;
}

export async function listAllResults(
  params?: { page?: number; limit?: number; examId?: string }
): Promise<ApiResponse<{ results: AllResultSummary[]; total: number; page: number; totalPages: number }>> {
  const res = await apiClient.get<ApiResponse<{ results: AllResultSummary[]; total: number; page: number; totalPages: number }>>(
    "/api/results", { params }
  );
  return res.data;
}

export async function getResult(
  resultId: string
): Promise<ApiResponse<ResultDetail>> {
  const res = await apiClient.get<ApiResponse<ResultDetail>>(
    `/api/results/${resultId}`
  );
  return res.data;
}

export async function publishResult(
  reviewId: string,
  studentFeedback?: string,
  grade?: string
): Promise<ApiResponse<ResultDetail>> {
  const res = await apiClient.post<ApiResponse<ResultDetail>>(
    `/api/results/${reviewId}/publish`,
    { studentFeedback, grade }
  );
  return res.data;
}

export async function withdrawResult(
  resultId: string,
  withdrawReason: string
): Promise<ApiResponse<ResultDetail>> {
  const res = await apiClient.post<ApiResponse<ResultDetail>>(
    `/api/results/${resultId}/withdraw`,
    { withdrawReason }
  );
  return res.data;
}

export async function updateFeedback(
  resultId: string,
  studentFeedback: string
): Promise<ApiResponse<ResultDetail>> {
  const res = await apiClient.post<ApiResponse<ResultDetail>>(
    `/api/results/${resultId}/feedback`,
    { studentFeedback }
  );
  return res.data;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Colour for percentage display */
export function percentageColor(pct: number): string {
  if (pct >= 75) return "text-green-700";
  if (pct >= 50) return "text-yellow-700";
  return "text-red-600";
}

/** Badge colour for result status */
export const RESULT_STATUS_COLORS: Record<ResultStatus, string> = {
  PUBLISHED:  "bg-green-100 text-green-700 border-green-200",
  WITHDRAWN:  "bg-gray-100 text-gray-500 border-gray-200",
};
