import { get, post, patch, del } from "./apiClient";
import { ApiResponse } from "@/types";

export interface Subject {
  id: string;
  name: string;
  code: string;
  description?: string;
  language: string;
  createdAt: string;
  updatedAt: string;
}

export async function listSubjects(): Promise<ApiResponse<{ subjects: Subject[] }>> {
  return get<{ subjects: Subject[] }>("/api/subjects");
}

export async function getSubject(id: string): Promise<ApiResponse<{ subject: Subject }>> {
  return get<{ subject: Subject }>(`/api/subjects/${id}`);
}

export interface CreateSubjectPayload {
  name: string;
  code: string;
  description?: string;
  language: string;
}

export async function createSubject(
  payload: CreateSubjectPayload
): Promise<ApiResponse<{ subject: Subject }>> {
  return post<{ subject: Subject }>("/api/subjects", payload);
}

export async function updateSubject(
  id: string,
  payload: Partial<CreateSubjectPayload>
): Promise<ApiResponse<{ subject: Subject }>> {
  return patch<{ subject: Subject }>(`/api/subjects/${id}`, payload);
}

export async function deleteSubject(id: string): Promise<ApiResponse> {
  return del(`/api/subjects/${id}`);
}
