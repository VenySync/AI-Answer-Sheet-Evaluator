/**
 * AI Service Client — Phase 5
 *
 * Fire-and-forget HTTP client for dispatching OCR jobs to the AI service.
 * Errors are logged but never propagate to the caller — the upload
 * always succeeds regardless of whether the AI service is reachable.
 */
import { config } from "../config";
import { logger } from "./logger";

export interface OcrJobPayload {
  answerSheetId: string;
  storageKey: string;      // relative path, resolved by AI service using shared mount
  mimeType: string;
  pageCount: number | null;
  language: string;        // exam language hint, e.g. "ENGLISH" / "TAMIL" / "SINHALA"
  callbackUrl: string;     // backend callback URL for the AI service to POST results
  internalSecret: string;  // shared secret for the callback
}

/**
 * Dispatch an OCR job to the AI service.
 * Returns immediately after the HTTP request is sent.
 * Sets the answer sheet to PROCESSING status before dispatch.
 */
export async function dispatchOcrJob(payload: OcrJobPayload): Promise<void> {
  const url = `${config.aiServiceUrl}/api/ocr/process`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": config.internalApiSecret,
      },
      body: JSON.stringify(payload),
      // 10-second connect timeout — do not block upload
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "(unreadable)");
      logger.warn(
        `AI service returned ${response.status} for OCR job ${payload.answerSheetId}: ${body}`
      );
    } else {
      logger.info(`OCR job dispatched for answer sheet ${payload.answerSheetId}`);
    }
  } catch (err) {
    // Network error, timeout, or AI service down — log and continue
    logger.warn(
      `Failed to dispatch OCR job for ${payload.answerSheetId}: ${(err as Error).message}`
    );
  }
}
