/**
 * Internal Service — Phase 5 + 6
 *
 * Handles OCR callback, page registration, and evaluation callback
 * from the AI service worker.
 */
import { prisma } from "../../config/database";
import { logger } from "../../utils/logger";
import { OcrCallbackBody, EvaluationCallbackBody } from "./internal.validators";
import { v4 as uuidv4 } from "uuid";

/**
 * Register AnswerSheetPage rows for a given answer sheet.
 * Called by the AI service Celery worker before submitting OCR results,
 * so that page IDs exist in the DB before the callback arrives.
 * Idempotent: existing pages for the same sheet are reused.
 */
export async function registerPages(
  answerSheetId: string,
  pageCount: number
): Promise<string[]> {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
    include: { pages: { orderBy: { pageNumber: "asc" } } },
  });

  if (!sheet) {
    const err = new Error(`Answer sheet ${answerSheetId} not found.`);
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  // Build a map of existing pages
  const existingMap = new Map<number, string>();
  for (const p of sheet.pages) {
    existingMap.set(p.pageNumber, p.id);
  }

  const pageIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    for (let n = 1; n <= pageCount; n++) {
      if (existingMap.has(n)) {
        pageIds.push(existingMap.get(n)!);
      } else {
        const storageKey = `pages/${answerSheetId}/page-${n}.png`;
        const page = await tx.answerSheetPage.create({
          data: {
            id: uuidv4(),
            answerSheetId,
            pageNumber: n,
            storageKey,
          },
        });
        pageIds.push(page.id);
      }
    }
  });

  return pageIds;
}

export async function handleOcrCallback(body: OcrCallbackBody): Promise<void> {
  const { answerSheetId, status, errorMessage, pages } = body;

  // Verify the answer sheet exists
  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
    include: { pages: true },
  });

  if (!sheet) {
    const err = new Error(`Answer sheet ${answerSheetId} not found.`);
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  if (status === "FAILED") {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { uploadStatus: "FAILED" },
    });
    logger.warn(`OCR failed for answer sheet ${answerSheetId}: ${errorMessage ?? "no detail"}`);
    return;
  }

  // status === "PROCESSED"
  if (!pages || pages.length === 0) {
    // Edge case: success but no pages (blank document)
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { uploadStatus: "PROCESSED" },
    });
    return;
  }

  // Build a map from pageNumber → page.id for quick lookup
  const pageMap = new Map<number, string>();
  for (const p of sheet.pages) {
    pageMap.set(p.pageNumber, p.id);
  }

  // Upsert pages and OcrResult rows in a transaction
  await prisma.$transaction(async (tx) => {
    for (const pageResult of pages) {
      // Ensure the AnswerSheetPage record exists (it may not if the AI service
      // extracted pages that weren't pre-created by Phase 4).
      let pageId = pageResult.pageId;

      // Verify the pageId belongs to this answer sheet
      const pageRecord = sheet.pages.find((p) => p.id === pageId);
      if (!pageRecord) {
        logger.warn(
          `OCR callback references unknown page ${pageId} for sheet ${answerSheetId}. Skipping.`
        );
        continue;
      }

      // Delete any previous OCR result for this page (idempotent reprocessing)
      await tx.ocrResult.deleteMany({ where: { answerSheetPageId: pageId } });

      await tx.ocrResult.create({
        data: {
          answerSheetPageId: pageId,
          rawText: pageResult.rawText,
          confidence: pageResult.confidence,
          ocrEngine: pageResult.ocrEngine,
          languageDetected: pageResult.languageDetected ?? null,
          processingTimeMs: pageResult.processingTimeMs,
          metadata: pageResult.metadata ? (pageResult.metadata as import("@prisma/client").Prisma.InputJsonValue) : undefined,
        },
      });
    }

    await tx.answerSheet.update({
      where: { id: answerSheetId },
      data: { uploadStatus: "PROCESSED" },
    });
  });

  logger.info(
    `OCR callback processed for sheet ${answerSheetId}: ${pages.length} page(s) saved.`
  );

  // Phase 6: auto-dispatch evaluation job after successful OCR
  // Import here to avoid circular dependency at module load time
  setImmediate(async () => {
    try {
      const { dispatchEvaluationJob } = await import("../evaluation/evaluation.service");
      await dispatchEvaluationJob(answerSheetId);
    } catch (err) {
      logger.warn(`Auto-dispatch of evaluation job failed for ${answerSheetId}: ${(err as Error).message}`);
    }
  });
}

// ─── Evaluation Callback ──────────────────────────────────────────────────────

/**
 * Handle the POST /api/internal/evaluation-callback from the AI service.
 * Saves AiScore rows and updates evaluationStatus on the AnswerSheet.
 */
export async function handleEvaluationCallback(
  body: EvaluationCallbackBody
): Promise<void> {
  const { answerSheetId, status, errorMessage, scores } = body;

  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
  });

  if (!sheet) {
    const err = new Error(`Answer sheet ${answerSheetId} not found.`);
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  if (status === "FAILED") {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "FAILED" },
    });
    logger.warn(`Evaluation failed for sheet ${answerSheetId}: ${errorMessage ?? "no detail"}`);
    return;
  }

  // status === "COMPLETED"
  if (!scores || scores.length === 0) {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "COMPLETED" },
    });
    return;
  }

  await prisma.$transaction(async (tx) => {
    // Delete previous scores (idempotent)
    await tx.aiScore.deleteMany({ where: { answerSheetId } });

    for (const score of scores) {
      await tx.aiScore.create({
        data: {
          answerSheetId,
          questionId: score.questionId,
          criterionId: score.criterionId ?? null,
          studentText: score.studentText,
          referenceText: score.referenceText,
          similarityScore: score.similarityScore,
          awardedMarks: score.awardedMarks,
          maxMarks: score.maxMarks,
          rationale: score.rationale ?? null,
          modelUsed: score.modelUsed,
          processingTimeMs: score.processingTimeMs,
          metadata: score.metadata
            ? (score.metadata as import("@prisma/client").Prisma.InputJsonValue)
            : undefined,
        },
      });
    }

    await tx.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "COMPLETED" },
    });
  });

  logger.info(
    `Evaluation callback processed for sheet ${answerSheetId}: ${scores.length} score(s) saved.`
  );
}
