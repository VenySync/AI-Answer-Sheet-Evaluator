/**
 * Internal Controller — Phase 5
 *
 * Receives OCR results from the AI service worker via shared-secret auth.
 * NOT exposed to end users — machine-to-machine only.
 */
import { Request, Response, NextFunction } from "express";
import { OcrCallbackBodySchema, RegisterPagesBodySchema } from "./internal.validators";
import { handleOcrCallback, registerPages } from "./internal.service";

/**
 * POST /api/internal/ocr-callback
 */
export async function ocrCallbackHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = OcrCallbackBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid callback body.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    await handleOcrCallback(parsed.data);

    res.status(200).json({ success: true, message: "OCR callback processed." });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/internal/register-pages
 *
 * Called by the AI service Celery worker to create AnswerSheetPage records
 * before submitting OCR results, so the callback can reference valid page IDs.
 */
export async function registerPagesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = RegisterPagesBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid register-pages body.",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const pageIds = await registerPages(parsed.data.answerSheetId, parsed.data.pageCount);

    res.status(200).json({
      success: true,
      data: { pageIds },
    });
  } catch (err) {
    next(err);
  }
}
