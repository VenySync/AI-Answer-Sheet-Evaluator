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
