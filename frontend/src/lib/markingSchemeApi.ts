import { get, post, patch, del } from "./apiClient";
import { ApiResponse } from "@/types";

export interface MarkingCriterion {
  id: string;
  markingSchemeId: string;
  criterionText: string;
  description?: string;
  marks: number;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarkingScheme {
  id: string;
  questionId: string;
  description?: string;
  totalMarks: number;
  createdAt: string;
  updatedAt: string;
  criteria?: MarkingCriterion[];
}

export async function getMarkingScheme(
  questionId: string
): Promise<ApiResponse<{ markingScheme: MarkingScheme }>> {
  return get<{ markingScheme: MarkingScheme }>(
    `/api/questions/${questionId}/marking-scheme`
  );
}

export interface CreateMarkingSchemePayload {
  description?: string;
  totalMarks: number;
}

export async function createMarkingScheme(
  questionId: string,
  payload: CreateMarkingSchemePayload
): Promise<ApiResponse<{ markingScheme: MarkingScheme }>> {
  return post<{ markingScheme: MarkingScheme }>(
    `/api/questions/${questionId}/marking-scheme`,
    payload
  );
}

export async function updateMarkingScheme(
  questionId: string,
  payload: Partial<CreateMarkingSchemePayload>
): Promise<ApiResponse<{ markingScheme: MarkingScheme }>> {
  return patch<{ markingScheme: MarkingScheme }>(
    `/api/questions/${questionId}/marking-scheme`,
    payload
  );
}

// ─── Criteria ──────────────────────────────────────────────────────────────

export interface CreateCriterionPayload {
  criterionText: string;
  description?: string;
  marks: number;
  order: number;
}

export async function createCriterion(
  questionId: string,
  payload: CreateCriterionPayload
): Promise<ApiResponse<{ criterion: MarkingCriterion }>> {
  return post<{ criterion: MarkingCriterion }>(
    `/api/questions/${questionId}/marking-scheme/criteria`,
    payload
  );
}

export async function updateCriterion(
  questionId: string,
  criterionId: string,
  payload: Partial<CreateCriterionPayload>
): Promise<ApiResponse<{ criterion: MarkingCriterion }>> {
  return patch<{ criterion: MarkingCriterion }>(
    `/api/questions/${questionId}/marking-scheme/criteria/${criterionId}`,
    payload
  );
}

export async function deleteCriterion(
  questionId: string,
  criterionId: string
): Promise<ApiResponse> {
  return del(`/api/questions/${questionId}/marking-scheme/criteria/${criterionId}`);
}
