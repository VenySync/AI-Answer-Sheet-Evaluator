import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

export interface AnswerSheet {
  id: string;
  studentId: string;
  examId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: string;
  pageCount?: number;
  uploadStatus: "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED";
  notes?: string;
  createdAt: string;
  updatedAt: string;
  student?: { id: string; fullName: string; email: string };
  exam?: { id: string; title: string; academicYear: string };
}

export interface PaginatedAnswerSheets {
  answerSheets: AnswerSheet[];
  total: number;
  page: number;
  totalPages: number;
}

export interface ListAnswerSheetsParams {
  page?: number;
  limit?: number;
  examId?: string;
  studentId?: string;
  uploadStatus?: string;
}

export async function listAnswerSheets(
  params?: ListAnswerSheetsParams
): Promise<ApiResponse<PaginatedAnswerSheets>> {
  const res = await apiClient.get<ApiResponse<PaginatedAnswerSheets>>(
    "/api/answer-sheets",
    { params }
  );
  return res.data;
}

export async function getAnswerSheet(
  id: string
): Promise<ApiResponse<{ answerSheet: AnswerSheet }>> {
  const res = await apiClient.get<ApiResponse<{ answerSheet: AnswerSheet }>>(
    `/api/answer-sheets/${id}`
  );
  return res.data;
}

export async function getAnswerSheetStatus(
  id: string
): Promise<ApiResponse<{ id: string; uploadStatus: string }>> {
  const res = await apiClient.get<ApiResponse<{ id: string; uploadStatus: string }>>(
    `/api/answer-sheets/${id}/status`
  );
  return res.data;
}

/**
 * Upload an answer sheet file.
 * Returns the created AnswerSheet record.
 */
export async function uploadAnswerSheet(
  examId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<ApiResponse<{ answerSheet: AnswerSheet }>> {
  const form = new FormData();
  form.append("examId", examId);
  form.append("answerSheet", file);

  const res = await apiClient.post<ApiResponse<{ answerSheet: AnswerSheet }>>(
    "/api/answer-sheets/upload",
    form,
    {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    }
  );
  return res.data;
}

export async function deleteAnswerSheet(id: string): Promise<ApiResponse> {
  const res = await apiClient.delete<ApiResponse>(`/api/answer-sheets/${id}`);
  return res.data;
}

/** Build a URL to view/download the raw file (requires auth cookie). */
export function fileViewUrl(id: string): string {
  const base =
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  return `${base}/api/answer-sheets/${id}/file`;
}
