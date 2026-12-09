/**
 * Evaluation Service — Phase 6
 *
 * Retrieves AI scores for an answer sheet and dispatches the
 * evaluation job to the AI service after OCR completes.
 *
 * RBAC:
 *   - Students can read their own evaluation (after COMPLETED).
 *   - Teachers/Admins can read any evaluation.
 */
import { prisma } from "../../config/database";
import { config } from "../../config";
import { logger } from "../../utils/logger";
import { Role } from "@prisma/client";

function notFound(msg = "Answer sheet not found."): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 404;
  throw e;
}

function forbidden(msg = "You do not have permission to view this evaluation."): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 403;
  throw e;
}

// ─── Dispatch ─────────────────────────────────────────────────────────────────

/**
 * Dispatch an NLP evaluation job to the AI service.
 * Fire-and-forget — never throws, errors are logged only.
 */
export async function dispatchEvaluationJob(answerSheetId: string): Promise<void> {
  const url = `${config.aiServiceUrl}/api/evaluation/process`;

  try {
    // Set status to QUEUED before dispatching
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "QUEUED" },
    });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": config.internalApiSecret,
      },
      body: JSON.stringify({
        answerSheetId,
        callbackUrl: `http://localhost:${config.port}/api/internal/evaluation-callback`,
        internalSecret: config.internalApiSecret,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "(unreadable)");
      logger.warn(
        `AI service returned ${response.status} for evaluation job ${answerSheetId}: ${body}`
      );
    } else {
      logger.info(`Evaluation job dispatched for answer sheet ${answerSheetId}`);
    }
  } catch (err) {
    logger.warn(
      `Failed to dispatch evaluation job for ${answerSheetId}: ${(err as Error).message}`
    );
    // Reset status so it can be retried
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "FAILED" },
    }).catch(() => null);
  }
}

// ─── Read ─────────────────────────────────────────────────────────────────────

export async function getEvaluation(
  answerSheetId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
    include: {
      exam: { select: { id: true, title: true, language: true, maxMarks: true } },
      student: { select: { id: true, fullName: true, email: true } },
      aiScores: {
        orderBy: [{ questionId: "asc" }, { createdAt: "asc" }],
        include: {
          question: {
            select: {
              id: true,
              questionNumber: true,
              questionText: true,
              marks: true,
              questionType: true,
            },
          },
          criterion: {
            select: {
              id: true,
              criterionText: true,
              marks: true,
              order: true,
            },
          },
        },
      },
    },
  });

  if (!sheet) notFound();

  if (requestingUserRole === Role.STUDENT && sheet.studentId !== requestingUserId) {
    forbidden();
  }

  // Group scores by question
  const byQuestion = new Map<string, typeof sheet.aiScores>();
  for (const score of sheet.aiScores) {
    const existing = byQuestion.get(score.questionId) ?? [];
    existing.push(score);
    byQuestion.set(score.questionId, existing);
  }

  const questions = Array.from(byQuestion.entries()).map(([questionId, scores]) => {
    const q = scores[0].question;
    const totalAwarded = scores.reduce(
      (sum, s) => sum + Number(s.awardedMarks),
      0
    );
    const totalMax = scores.reduce((sum, s) => sum + Number(s.maxMarks), 0);

    return {
      questionId,
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      questionType: q.questionType,
      totalAwardedMarks: totalAwarded,
      totalMaxMarks: totalMax,
      criteria: scores.map((s) => ({
        id: s.id,
        criterionId: s.criterionId,
        criterionText: s.criterion?.criterionText ?? "Overall",
        criterionOrder: s.criterion?.order ?? 0,
        criterionMaxMarks: s.criterion ? Number(s.criterion.marks) : Number(s.maxMarks),
        studentText: s.studentText,
        referenceText: s.referenceText,
        similarityScore: s.similarityScore,
        awardedMarks: Number(s.awardedMarks),
        maxMarks: Number(s.maxMarks),
        rationale: s.rationale,
        modelUsed: s.modelUsed,
        processingTimeMs: s.processingTimeMs,
      })),
    };
  });

  const overallAwarded = questions.reduce((s, q) => s + q.totalAwardedMarks, 0);
  const overallMax = Number(sheet.exam.maxMarks);

  return {
    id: sheet.id,
    evaluationStatus: sheet.evaluationStatus,
    uploadStatus: sheet.uploadStatus,
    createdAt: sheet.createdAt,
    updatedAt: sheet.updatedAt,
    exam: sheet.exam,
    student: sheet.student,
    overallAwardedMarks: overallAwarded,
    overallMaxMarks: overallMax,
    questions,
    evaluationDisclaimer:
      "AI-generated scores are provisional. Marks must be verified and approved by a teacher before they become official.",
  };
}
