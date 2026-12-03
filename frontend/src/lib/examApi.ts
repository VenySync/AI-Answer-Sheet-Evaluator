import { get, post, patch, del } from "./apiClient";
import { ApiResponse } from "@/types";

export interface Exam {
  id: string;
  title: string;
  description?: string;
  subjectId: string;
  createdByUserId: string;
  academicYear: string;
  language: string;
  durationMinutes: number;
  startDate?: string;
  endDate?: string;
  maxMarks: number;
  passMarks: number;
  status: "DRAFT" | "PUBLISHED" | "COMPLETED" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  subject?: { name: string; code: string };
  createdBy?: { fullName: string; email: string };
  questions?: unknown[];
}

export interface ListExamsParams {
  page?: number;
  limit?: number;
  status?: string;
  subjectId?: string;
  language?: string;
}

export interface PaginatedExams {
  exams: Exam[];
  total: number;
  page: number;
  totalPages: number;
}

export async function listExams(
  params?: ListExamsParams
): Promise<ApiResponse<PaginatedExams>> {
  return get<PaginatedExams>("/api/exams", params);
}

export async function getExam(id: string): Promise<ApiResponse<{ exam: Exam }>> {
  return get<{ exam: Exam }>(`/api/exams/${id}`);
}

export interface CreateExamPayload {
  title: string;
  description?: string;
  subjectId: string;
  academicYear: string;
  language: string;
  durationMinutes: number;
  startDate?: string;
  endDate?: string;
  maxMarks: number;
  passMarks: number;
}

export async function createExam(
  payload: CreateExamPayload
): Promise<ApiResponse<{ exam: Exam }>> {
  return post<{ exam: Exam }>("/api/exams", payload);
}

export async function updateExam(
  id: string,
  payload: Partial<CreateExamPayload>
): Promise<ApiResponse<{ exam: Exam }>> {
  return patch<{ exam: Exam }>(`/api/exams/${id}`, payload);
}

export async function deleteExam(id: string): Promise<ApiResponse> {
  return del(`/api/exams/${id}`);
}

export async function publishExam(id: string): Promise<ApiResponse<{ exam: Exam }>> {
  return patch<{ exam: Exam }>(`/api/exams/${id}/publish`, {});
}

export async function unpublishExam(id: string): Promise<ApiResponse<{ exam: Exam }>> {
  return patch<{ exam: Exam }>(`/api/exams/${id}/unpublish`, {});
}
