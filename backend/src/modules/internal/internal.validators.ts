/**
 * Internal API Validators — Phase 5
 *
 * Zod schemas for the OCR callback request body.
 * This endpoint is called by the AI service worker, not by users.
 */
import { z } from "zod";

// --- OCR Callback -----------------------------------------------------------

export const OcrPageResultSchema = z.object({
  pageId: z.string().uuid(),
  rawText: z.string(),
  confidence: z.number().min(0).max(1),
  ocrEngine: z.enum(["PADDLEOCR", "TESSERACT", "TROCR", "CUSTOM"]),
  languageDetected: z.string().max(50).optional(),
  processingTimeMs: z.number().int().min(0),
  metadata: z.record(z.unknown()).optional(),
});

export const OcrCallbackBodySchema = z.object({
  answerSheetId: z.string().uuid(),
  status: z.enum(["PROCESSED", "FAILED"]),
  errorMessage: z.string().optional(),
  pages: z.array(OcrPageResultSchema).optional(),
});

export type OcrCallbackBody = z.infer<typeof OcrCallbackBodySchema>;
export type OcrPageResult = z.infer<typeof OcrPageResultSchema>;

// --- Register Pages ---------------------------------------------------------

export const RegisterPagesBodySchema = z.object({
  answerSheetId: z.string().uuid(),
  pageCount: z.number().int().min(1).max(500),
});

export type RegisterPagesBody = z.infer<typeof RegisterPagesBodySchema>;

// --- Evaluation Callback ----------------------------------------------------

export const AiScoreItemSchema = z.object({
  questionId: z.string().uuid(),
  criterionId: z.string().uuid().optional(),
  studentText: z.string(),
  referenceText: z.string(),
  similarityScore: z.number().min(0).max(1),
  awardedMarks: z.number().min(0),
  maxMarks: z.number().min(0),
  rationale: z.string().optional(),
  modelUsed: z.string().max(100),
  processingTimeMs: z.number().int().min(0),
  metadata: z.record(z.unknown()).optional(),
});

export const EvaluationCallbackBodySchema = z.object({
  answerSheetId: z.string().uuid(),
  status: z.enum(["COMPLETED", "FAILED"]),
  errorMessage: z.string().optional(),
  scores: z.array(AiScoreItemSchema).optional(),
});

export type EvaluationCallbackBody = z.infer<typeof EvaluationCallbackBodySchema>;
export type AiScoreItem = z.infer<typeof AiScoreItemSchema>;
