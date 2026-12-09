/**
 * Evaluation API Client — Phase 6
 *
 * Fetches AI-generated NLP evaluation scores for a given answer sheet.
 *
 * IMPORTANT: All scores returned by this API are AI-generated suggestions only.
 * A teacher must review and approve all marks before they become official.
 */
import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export type EvaluationStatus =
  | "NOT_STARTED"
  | "QUEUED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export interface CriterionScore {
  id: string;
  criterionId: string | null;
  criterionText: string;
  criterionOrder: number;
  criterionMaxMarks: number;
  studentText: string;
  referenceText: string;
  similarityScore: number;    // 0.0 – 1.0
  awardedMarks: number;
  maxMarks: number;
  rationale: string | null;
  modelUsed: string;
  processingTimeMs: number;
}

export interface QuestionEvaluation {
  questionId: string;
  questionNumber: number;
  questionText: string;
  questionType: string;
  totalAwardedMarks: number;
  totalMaxMarks: number;
  criteria: CriterionScore[];
}

export interface EvaluationDetail {
  id: string;
  evaluationStatus: EvaluationStatus;
  uploadStatus: string;
  createdAt: string;
  updatedAt: string;
  exam: {
    id: string;
    title: string;
    language: string;
    maxMarks: string | number;
  };
  student: {
    id: string;
    fullName: string;
    email: string;
  };
  overallAwardedMarks: number;
  overallMaxMarks: number;
  questions: QuestionEvaluation[];
  /** Always present — mandatory disclaimer that scores are AI-generated */
  evaluationDisclaimer: string;
}

// ─── API functions ────────────────────────────────────────────────────────────

/**
 * Fetch evaluation results for an answer sheet.
 * Students can only view their own sheets.
 * Teachers and Admins can view any sheet.
 */
export async function getEvaluation(
  answerSheetId: string
): Promise<ApiResponse<EvaluationDetail>> {
  const res = await apiClient.get<ApiResponse<EvaluationDetail>>(
    `/api/answer-sheets/${answerSheetId}/evaluation`
  );
  return res.data;
}

/**
 * Trigger re-evaluation of an answer sheet.
 * Only TEACHER and ADMIN roles can call this.
 */
export async function triggerEvaluation(
  answerSheetId: string
): Promise<ApiResponse> {
  const res = await apiClient.post<ApiResponse>(
    `/api/answer-sheets/${answerSheetId}/evaluation/trigger`
  );
  return res.data;
}

// ─── Display helpers ──────────────────────────────────────────────────────────

/** Colour classes for the similarity score badge */
export function similarityColor(score: number): string {
  if (score >= 0.8) return "text-green-700 bg-green-100 border-green-200";
  if (score >= 0.5) return "text-yellow-700 bg-yellow-100 border-yellow-200";
  if (score >= 0.2) return "text-orange-700 bg-orange-100 border-orange-200";
  return "text-red-700 bg-red-100 border-red-200";
}

/** Colour classes for awarded marks relative to max */
export function marksColor(awarded: number, max: number): string {
  if (max === 0) return "text-gray-500";
  const pct = awarded / max;
  if (pct >= 0.8) return "text-green-700 font-semibold";
  if (pct >= 0.5) return "text-yellow-700 font-semibold";
  return "text-red-600 font-semibold";
}

/** Format similarity as a percentage */
export function formatSimilarity(score: number): string {
  return `${Math.round(score * 100)}%`;
}

/** Colour classes for EvaluationStatus badge */
export const EVAL_STATUS_COLORS: Record<EvaluationStatus, string> = {
  NOT_STARTED: "bg-gray-100 text-gray-600",
  QUEUED:      "bg-blue-100 text-blue-700",
  PROCESSING:  "bg-indigo-100 text-indigo-700",
  COMPLETED:   "bg-green-100 text-green-700",
  FAILED:      "bg-red-100 text-red-700",
};

/** Human-readable labels for EvaluationStatus */
export const EVAL_STATUS_LABELS: Record<EvaluationStatus, string> = {
  NOT_STARTED: "Not Started",
  QUEUED:      "Queued",
  PROCESSING:  "Processing…",
  COMPLETED:   "Completed",
  FAILED:      "Failed",
};
