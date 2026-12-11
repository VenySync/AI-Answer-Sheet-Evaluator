/**
 * Research API Client — Phase 9
 */
import apiClient from "./apiClient";
import { ApiResponse } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface DashboardSummary {
  sheets: { total: number; processed: number; failed: number; processingRate: number | null };
  pages: { total: number; withOcrResults: number };
  evaluation: { total: number; completed: number; completionRate: number | null };
  review: { total: number; approved: number; rejected: number; approvalRate: number | null };
  publication: { total: number };
  groundTruth: { availablePages: number; note: string };
  languageDistribution: { language: string; examCount: number }[];
}

export interface CerWerMetric {
  language: string;
  ocrEngine: string;
  sampleCount: number;
  avgCER: number | null;
  avgWER: number | null;
  minCER: number | null;
  maxCER: number | null;
}

export interface OcrEngineStatRow {
  ocrEngine: string;
  languageDetected: string | null;
  count: number;
  avgConfidence: number | null;
  avgProcessingMs: number | null;
}

export interface ProcessingTimeStats {
  sampleCount: number;
  avgMs: number | null;
  medianMs: number | null;
  p95Ms: number | null;
  minMs: number | null;
  maxMs: number | null;
}

export interface OcrMetrics {
  groundTruthSampleCount: number;
  cerWerMetrics: CerWerMetric[];
  cerWerNote: string;
  engineStats: OcrEngineStatRow[];
  processingTimes: ProcessingTimeStats;
}

export interface ScoreMetrics {
  sampleCount: number;
  mae: number | null;
  rmse: number | null;
  normalisedMae: number | null;
  meanAiMarks: number | null;
  meanTeacherMarks: number | null;
  teacherModificationRate: number | null;
}

export interface EvaluationMetrics {
  overall: ScoreMetrics;
  byLanguage: Record<string, ScoreMetrics>;
  sampleNote: string;
  disclaimer: string;
}

export interface ProcessingPerformance {
  ocr: ProcessingTimeStats;
  evaluation: ProcessingTimeStats;
  failures: { ocrFailures: number; evaluationFailures: number };
  engineBreakdown: Record<string, { count: number; avgMs: number }>;
}

export interface ResearchFilters {
  from?: string;
  to?: string;
  language?: string;
  examId?: string;
}

// ─── API functions ────────────────────────────────────────────────────────────

export async function getResearchSummary(
  filters?: ResearchFilters
): Promise<ApiResponse<DashboardSummary>> {
  const res = await apiClient.get<ApiResponse<DashboardSummary>>(
    "/api/research/summary", { params: filters }
  );
  return res.data;
}

export async function getOcrMetrics(
  filters?: ResearchFilters
): Promise<ApiResponse<OcrMetrics>> {
  const res = await apiClient.get<ApiResponse<OcrMetrics>>(
    "/api/research/ocr-metrics", { params: filters }
  );
  return res.data;
}

export async function getEvaluationMetrics(
  filters?: ResearchFilters
): Promise<ApiResponse<EvaluationMetrics>> {
  const res = await apiClient.get<ApiResponse<EvaluationMetrics>>(
    "/api/research/evaluation-metrics", { params: filters }
  );
  return res.data;
}

export async function getProcessingPerformance(
  filters?: ResearchFilters
): Promise<ApiResponse<ProcessingPerformance>> {
  const res = await apiClient.get<ApiResponse<ProcessingPerformance>>(
    "/api/research/processing-performance", { params: filters }
  );
  return res.data;
}

export async function addGroundTruth(
  answerSheetPageId: string,
  transcribedText: string,
  language: "ENGLISH" | "TAMIL" | "SINHALA",
  notes?: string
): Promise<ApiResponse> {
  const res = await apiClient.post<ApiResponse>("/api/research/ground-truth", {
    answerSheetPageId, transcribedText, language, notes,
  });
  return res.data;
}

export async function listGroundTruth(
  params?: { page?: number; limit?: number; language?: string }
): Promise<ApiResponse> {
  const res = await apiClient.get<ApiResponse>("/api/research/ground-truth", { params });
  return res.data;
}

export function evaluationCsvUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  return `${base}/api/research/export/evaluation.csv`;
}

export function ocrCsvUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  return `${base}/api/research/export/ocr.csv`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format a metric number safely (null → "N/A") */
export function fmt(v: number | null, decimals = 4): string {
  if (v === null || v === undefined) return "N/A";
  return v.toFixed(decimals);
}

/** Format ms to human readable */
export function fmtMs(v: number | null): string {
  if (v === null || v === undefined) return "N/A";
  if (v < 1000) return `${Math.round(v)}ms`;
  return `${(v / 1000).toFixed(2)}s`;
}

/** Colour class for a metric value (lower = better for error rates) */
export function errorRateColor(v: number | null): string {
  if (v === null) return "text-gray-400";
  if (v <= 0.1) return "text-green-700";
  if (v <= 0.3) return "text-yellow-700";
  return "text-red-600";
}
