/**
 * OCR API Client — Phase 5
 *
 * Fetches OCR results for a given answer sheet from the backend.
 */
import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export type OcrEngine = "PADDLEOCR" | "TESSERACT" | "TROCR" | "CUSTOM";

export interface OcrResult {
  id: string;
  rawText: string;
  confidence: number;       // 0.0 – 1.0
  ocrEngine: OcrEngine;
  languageDetected: string | null;
  processingTimeMs: number;
  createdAt: string;
}

export interface OcrPage {
  id: string;
  pageNumber: number;
  createdAt: string;
  ocrResult: OcrResult | null;
}

export interface OcrDetail {
  id: string;
  uploadStatus: string;
  originalFilename: string;
  mimeType: string;
  pageCount: number | null;
  createdAt: string;
  updatedAt: string;
  exam: {
    id: string;
    title: string;
    language: string;
    academicYear: string;
  };
  student: {
    id: string;
    fullName: string;
    email: string;
  };
  pages: OcrPage[];
  /** Always present — reminds UI that OCR text is unverified AI output */
  ocrDisclaimer: string;
}

// ─── API functions ────────────────────────────────────────────────────────────

/**
 * Fetch OCR results for an answer sheet.
 * Students can only view their own sheets.
 * Teachers and Admins can view any sheet.
 */
export async function getOcrResults(
  answerSheetId: string
): Promise<ApiResponse<OcrDetail>> {
  const res = await apiClient.get<ApiResponse<OcrDetail>>(
    `/api/answer-sheets/${answerSheetId}/ocr`
  );
  return res.data;
}

/** Human-readable engine labels for display */
export const ENGINE_LABELS: Record<OcrEngine, string> = {
  PADDLEOCR: "PaddleOCR (PP-OCRv4)",
  TESSERACT: "Tesseract 5",
  TROCR: "TrOCR (English fallback)",
  CUSTOM: "Custom Model",
};

/** Colour classes for confidence score badges */
export function confidenceColor(confidence: number): string {
  if (confidence >= 0.8) return "text-green-700 bg-green-100";
  if (confidence >= 0.5) return "text-yellow-700 bg-yellow-100";
  return "text-red-700 bg-red-100";
}

/** Format confidence as a percentage string */
export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}
