import { get, post, patch, del } from "./apiClient";
import { ApiResponse } from "@/types";

export interface SubQuestion {
  id: string;
  questionId: string;
  subNumber: string;
  text: string;
  marks: number;
  createdAt: string;
  updatedAt: string;
}

export interface Question {
  id: string;
  examId: string;
  questionNumber: number;
  questionText: string;
  questionType: "SHORT_ANSWER" | "LONG_ANSWER" | "ESSAY" | "STRUCTURED";
  marks: number;
  instructions?: string;
  createdAt: string;
  updatedAt: string;
  subQuestions?: SubQuestion[];
  markingScheme?: unknown;
}

export async function listQuestions(
  examId: string
): Promise<ApiResponse<{ questions: Question[] }>> {
  return get<{ questions: Question[] }>(`/api/exams/${examId}/questions`);
}

export async function getQuestion(
  examId: string,
  questionId: string
): Promise<ApiResponse<{ question: Question }>> {
  return get<{ question: Question }>(`/api/exams/${examId}/questions/${questionId}`);
}

export interface CreateQuestionPayload {
  questionNumber: number;
  questionText: string;
  questionType: string;
  marks: number;
  instructions?: string;
}

export async function createQuestion(
  examId: string,
  payload: CreateQuestionPayload
): Promise<ApiResponse<{ question: Question }>> {
  return post<{ question: Question }>(`/api/exams/${examId}/questions`, payload);
}

export async function updateQuestion(
  examId: string,
  questionId: string,
  payload: Partial<CreateQuestionPayload>
): Promise<ApiResponse<{ question: Question }>> {
  return patch<{ question: Question }>(
    `/api/exams/${examId}/questions/${questionId}`,
    payload
  );
}

export async function deleteQuestion(
  examId: string,
  questionId: string
): Promise<ApiResponse> {
  return del(`/api/exams/${examId}/questions/${questionId}`);
}

// ─── Sub-questions ─────────────────────────────────────────────────────────

export interface CreateSubQuestionPayload {
  subNumber: string;
  text: string;
  marks: number;
}

export async function listSubQuestions(
  examId: string,
  questionId: string
): Promise<ApiResponse<{ subQuestions: SubQuestion[] }>> {
  return get<{ subQuestions: SubQuestion[] }>(
    `/api/exams/${examId}/questions/${questionId}/sub-questions`
  );
}

export async function createSubQuestion(
  examId: string,
  questionId: string,
  payload: CreateSubQuestionPayload
): Promise<ApiResponse<{ subQuestion: SubQuestion }>> {
  return post<{ subQuestion: SubQuestion }>(
    `/api/exams/${examId}/questions/${questionId}/sub-questions`,
    payload
  );
}

export async function updateSubQuestion(
  examId: string,
  questionId: string,
  subId: string,
  payload: Partial<CreateSubQuestionPayload>
): Promise<ApiResponse<{ subQuestion: SubQuestion }>> {
  return patch<{ subQuestion: SubQuestion }>(
    `/api/exams/${examId}/questions/${questionId}/sub-questions/${subId}`,
    payload
  );
}

export async function deleteSubQuestion(
  examId: string,
  questionId: string,
  subId: string
): Promise<ApiResponse> {
  return del(`/api/exams/${examId}/questions/${questionId}/sub-questions/${subId}`);
}
