/**
 * Research Service — Phase 9
 *
 * Aggregates metrics from existing Phase 1–8 tables.
 * Never modifies source records.
 * CER/WER computed only where ground-truth transcripts exist.
 * MAE/RMSE computed only from APPROVED TeacherReview records.
 */
import { prisma } from "../../config/database";
import { Role } from "@prisma/client";
import {
  OcrMetricPair,
  ScorePair,
  aggregateOcrMetrics,
  aggregateScoreMetrics,
  aggregateScoreMetricsByLanguage,
  aggregateProcessingTimes,
  ProcessingTimeSample,
  toCsv,
} from "./metrics.utils";

function forbidden(msg: string): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 403;
  throw e;
}

function requireResearchAccess(role: Role) {
  if (role !== Role.RESEARCHER && role !== Role.ADMIN) {
    forbidden("Only researchers and admins can access the research dashboard.");
  }
}

// ─── Date range helpers ───────────────────────────────────────────────────────

function dateFilter(from?: string, to?: string) {
  const f: { gte?: Date; lte?: Date } = {};
  if (from) f.gte = new Date(from);
  if (to)   f.lte = new Date(to);
  return Object.keys(f).length ? f : undefined;
}

// ─── Summary ──────────────────────────────────────────────────────────────────

export async function getDashboardSummary(
  actorRole: Role,
  filters: { from?: string; to?: string; language?: string; examId?: string }
) {
  requireResearchAccess(actorRole);

  const { from, to, language, examId } = filters;
  const dateRange = dateFilter(from, to);

  const [
    totalSheets,
    processedSheets,
    failedSheets,
    totalPages,
    totalOcrResults,
    totalEvaluations,
    completedEvaluations,
    totalReviews,
    approvedReviews,
    rejectedReviews,
    totalPublished,
    totalGroundTruth,
    languageCounts,
  ] = await Promise.all([
    prisma.answerSheet.count({
      where: {
        ...(examId && { examId }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.answerSheet.count({
      where: {
        uploadStatus: "PROCESSED",
        ...(examId && { examId }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.answerSheet.count({
      where: {
        uploadStatus: "FAILED",
        ...(examId && { examId }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.answerSheetPage.count({
      where: {
        ...(examId && { answerSheet: { examId } }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.ocrResult.count({
      where: {
        ...(language && { languageDetected: language.toLowerCase().slice(0, 2) }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.answerSheet.count({
      where: {
        evaluationStatus: { in: ["COMPLETED", "FAILED"] },
        ...(examId && { examId }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.answerSheet.count({
      where: {
        evaluationStatus: "COMPLETED",
        ...(examId && { examId }),
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.teacherReview.count({
      where: { ...(dateRange && { createdAt: dateRange }) },
    }),
    prisma.teacherReview.count({
      where: {
        status: "APPROVED",
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.teacherReview.count({
      where: {
        status: "REJECTED",
        ...(dateRange && { createdAt: dateRange }),
      },
    }),
    prisma.publishedResult.count({
      where: {
        status: "PUBLISHED",
        ...(examId && { examId }),
        ...(dateRange && { publishedAt: dateRange }),
      },
    }),
    prisma.groundTruthTranscript.count(),
    prisma.exam.groupBy({
      by: ["language"],
      _count: { id: true },
      where: {
        answerSheets: {
          some: {
            ...(dateRange && { createdAt: dateRange }),
          },
        },
      },
    }),
  ]);

  return {
    sheets: {
      total: totalSheets,
      processed: processedSheets,
      failed: failedSheets,
      processingRate: totalSheets > 0
        ? Math.round((processedSheets / totalSheets) * 10000) / 100
        : null,
    },
    pages: {
      total: totalPages,
      withOcrResults: totalOcrResults,
    },
    evaluation: {
      total: totalEvaluations,
      completed: completedEvaluations,
      completionRate: totalEvaluations > 0
        ? Math.round((completedEvaluations / totalEvaluations) * 10000) / 100
        : null,
    },
    review: {
      total: totalReviews,
      approved: approvedReviews,
      rejected: rejectedReviews,
      approvalRate: totalReviews > 0
        ? Math.round((approvedReviews / totalReviews) * 10000) / 100
        : null,
    },
    publication: {
      total: totalPublished,
    },
    groundTruth: {
      availablePages: totalGroundTruth,
      note: totalGroundTruth === 0
        ? "No ground-truth transcripts have been entered. CER/WER cannot be calculated until verified transcriptions are provided by a researcher."
        : `${totalGroundTruth} pages have verified ground-truth transcripts available for CER/WER calculation.`,
    },
    languageDistribution: languageCounts.map((l) => ({
      language: l.language,
      examCount: l._count.id,
    })),
  };
}

// ─── OCR Metrics ──────────────────────────────────────────────────────────────

export async function getOcrMetrics(
  actorRole: Role,
  filters: { from?: string; to?: string; language?: string }
) {
  requireResearchAccess(actorRole);

  const { from, to, language } = filters;
  const dateRange = dateFilter(from, to);

  // Fetch pages with both OcrResult and GroundTruthTranscript
  const pagesWithGT = await prisma.answerSheetPage.findMany({
    where: {
      groundTruth: { isNot: null },
      ocrResults: { some: {} },
      ...(dateRange && { createdAt: dateRange }),
      ...(language && {
        groundTruth: { language: language.toUpperCase() },
      }),
    },
    include: {
      ocrResults: { orderBy: { createdAt: "desc" }, take: 1 },
      groundTruth: true,
      answerSheet: {
        include: {
          exam: { select: { language: true } },
        },
      },
    },
  });

  // Raw OCR stats (all pages, no ground truth required)
  const ocrEngineStats = await prisma.ocrResult.groupBy({
    by: ["ocrEngine", "languageDetected"],
    _count: { id: true },
    _avg: { confidence: true, processingTimeMs: true },
    where: {
      ...(dateRange && { createdAt: dateRange }),
    },
  });

  // Build pairs for CER/WER only where ground truth exists
  const pairs: OcrMetricPair[] = pagesWithGT
    .filter((p) => p.ocrResults[0] && p.groundTruth)
    .map((p) => ({
      hypothesis: p.ocrResults[0].rawText,
      reference:  p.groundTruth!.transcribedText,
      language:   p.groundTruth!.language,
      ocrEngine:  p.ocrResults[0].ocrEngine,
    }));

  const cerWerMetrics = aggregateOcrMetrics(pairs);

  const groundTruthSampleCount = pagesWithGT.length;

  return {
    groundTruthSampleCount,
    cerWerMetrics: cerWerMetrics.length > 0 ? cerWerMetrics : [],
    cerWerNote: groundTruthSampleCount === 0
      ? "CER and WER cannot be computed: no verified ground-truth transcripts are available. Add ground-truth data via POST /api/research/ground-truth to enable these metrics."
      : `CER/WER computed from ${groundTruthSampleCount} verified page(s).`,
    engineStats: ocrEngineStats.map((s) => ({
      ocrEngine: s.ocrEngine,
      languageDetected: s.languageDetected,
      count: s._count.id,
      avgConfidence: s._avg.confidence !== null
        ? Math.round((s._avg.confidence ?? 0) * 10000) / 100
        : null,
      avgProcessingMs: s._avg.processingTimeMs !== null
        ? Math.round(s._avg.processingTimeMs ?? 0)
        : null,
    })),
    processingTimes: aggregateProcessingTimes(
      (await prisma.ocrResult.findMany({
        select: { processingTimeMs: true, languageDetected: true, ocrEngine: true },
        where: { ...(dateRange && { createdAt: dateRange }) },
      })).map((r) => ({
        processingTimeMs: r.processingTimeMs,
        language: r.languageDetected ?? "unknown",
        engine: r.ocrEngine,
      }))
    ),
  };
}

// ─── AI Evaluation Metrics ────────────────────────────────────────────────────

export async function getEvaluationMetrics(
  actorRole: Role,
  filters: { from?: string; to?: string; language?: string; examId?: string }
) {
  requireResearchAccess(actorRole);

  const { from, to, language, examId } = filters;
  const dateRange = dateFilter(from, to);

  // Fetch approved reviews with both AiScore and ReviewedCriterionMark
  const approvedReviews = await prisma.teacherReview.findMany({
    where: {
      status: "APPROVED",
      ...(dateRange && { reviewedAt: dateRange }),
      ...(examId && { answerSheet: { examId } }),
    },
    include: {
      answerSheet: {
        include: {
          exam: { select: { language: true } },
        },
      },
      criterionMarks: {
        include: {
          aiScore: { select: { awardedMarks: true, maxMarks: true } },
        },
      },
    },
  });

  // Build paired score data
  const pairs: ScorePair[] = [];
  for (const review of approvedReviews) {
    const lang = review.answerSheet.exam.language;
    if (language && lang !== language.toUpperCase()) continue;

    for (const mark of review.criterionMarks) {
      if (!mark.aiScore) continue;
      pairs.push({
        aiMarks:      Number(mark.aiScore.awardedMarks),
        teacherMarks: Number(mark.approvedMarks),
        maxMarks:     Number(mark.maxMarks),
        language:     lang,
        questionId:   mark.questionId,
      });
    }
  }

  const overall = aggregateScoreMetrics(pairs);
  const byLanguage = aggregateScoreMetricsByLanguage(pairs);

  // Convert Map to plain object for JSON serialisation
  const byLanguageObj: Record<string, ReturnType<typeof aggregateScoreMetrics>> = {};
  for (const [lang, metrics] of byLanguage.entries()) {
    byLanguageObj[lang] = metrics;
  }

  return {
    overall,
    byLanguage: byLanguageObj,
    sampleNote: overall.sampleCount === 0
      ? "No approved review data yet. MAE and RMSE will be available after teacher reviews are completed."
      : `Metrics computed from ${overall.sampleCount} criterion-level pairs across ${approvedReviews.length} approved review(s).`,
    disclaimer: "AI similarity scores are proxies, not verified grading accuracy. These metrics measure how closely AI suggestions aligned with teacher decisions on the available reviewed sample.",
  };
}

// ─── Processing Performance ───────────────────────────────────────────────────

export async function getProcessingPerformance(
  actorRole: Role,
  filters: { from?: string; to?: string }
) {
  requireResearchAccess(actorRole);

  const { from, to } = filters;
  const dateRange = dateFilter(from, to);

  const [ocrTimes, evalTimes, ocrFailures, evalFailures] = await Promise.all([
    prisma.ocrResult.findMany({
      select: { processingTimeMs: true, languageDetected: true, ocrEngine: true },
      where: { ...(dateRange && { createdAt: dateRange }) },
    }),
    prisma.aiScore.findMany({
      select: { processingTimeMs: true },
      where: { ...(dateRange && { createdAt: dateRange }) },
    }),
    prisma.answerSheet.count({
      where: {
        uploadStatus: "FAILED",
        ...(dateRange && { updatedAt: dateRange }),
      },
    }),
    prisma.answerSheet.count({
      where: {
        evaluationStatus: "FAILED",
        ...(dateRange && { updatedAt: dateRange }),
      },
    }),
  ]);

  const ocrSamples: ProcessingTimeSample[] = ocrTimes.map((r) => ({
    processingTimeMs: r.processingTimeMs,
    language: r.languageDetected ?? "unknown",
    engine: r.ocrEngine,
  }));

  const evalSamples: ProcessingTimeSample[] = evalTimes.map((r) => ({
    processingTimeMs: r.processingTimeMs,
    language: "all",
    engine: "LaBSE",
  }));

  return {
    ocr:        aggregateProcessingTimes(ocrSamples),
    evaluation: aggregateProcessingTimes(evalSamples),
    failures: {
      ocrFailures,
      evaluationFailures: evalFailures,
    },
    engineBreakdown: ocrSamples.length > 0
      ? (() => {
          const byEngine = new Map<string, number[]>();
          for (const s of ocrSamples) {
            const times = byEngine.get(s.engine) ?? [];
            times.push(s.processingTimeMs);
            byEngine.set(s.engine, times);
          }
          const result: Record<string, { count: number; avgMs: number }> = {};
          for (const [engine, times] of byEngine.entries()) {
            result[engine] = {
              count: times.length,
              avgMs: Math.round(times.reduce((s, v) => s + v, 0) / times.length),
            };
          }
          return result;
        })()
      : {},
  };
}

// ─── Ground Truth CRUD ────────────────────────────────────────────────────────

export async function addGroundTruth(
  pageId: string,
  transcribedText: string,
  language: string,
  notes: string | undefined,
  actorId: string,
  actorRole: Role
) {
  requireResearchAccess(actorRole);

  const page = await prisma.answerSheetPage.findUnique({ where: { id: pageId } });
  if (!page) {
    const e = new Error("Page not found."); (e as { statusCode?: number }).statusCode = 404; throw e;
  }

  return prisma.groundTruthTranscript.upsert({
    where: { answerSheetPageId: pageId },
    create: {
      answerSheetPageId: pageId,
      transcribedText,
      language: language.toUpperCase(),
      notes: notes ?? null,
      transcribedById: actorId,
    },
    update: {
      transcribedText,
      language: language.toUpperCase(),
      notes: notes ?? null,
      transcribedById: actorId,
    },
  });
}

export async function listGroundTruth(
  actorRole: Role,
  filters: { language?: string; page: number; limit: number }
) {
  requireResearchAccess(actorRole);

  const { language, page, limit } = filters;
  const skip = (page - 1) * limit;
  const where = language ? { language: language.toUpperCase() } : {};

  const [items, total] = await Promise.all([
    prisma.groundTruthTranscript.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        page: { select: { id: true, pageNumber: true, answerSheetId: true } },
        transcribedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.groundTruthTranscript.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

// ─── CSV Export ───────────────────────────────────────────────────────────────

/**
 * Export aggregate evaluation metrics to CSV.
 * Never includes student names, emails, or IDs.
 */
export async function exportEvaluationCsv(
  actorRole: Role,
  filters: { from?: string; to?: string; language?: string }
): Promise<string> {
  requireResearchAccess(actorRole);

  const metrics = await getEvaluationMetrics(actorRole, filters);

  // Build rows from byLanguage breakdown — no PII
  const rows: Record<string, unknown>[] = Object.entries(metrics.byLanguage).map(
    ([lang, m]) => ({
      language: lang,
      sampleCount: m.sampleCount,
      mae: m.mae !== null ? m.mae.toFixed(4) : "N/A",
      rmse: m.rmse !== null ? m.rmse.toFixed(4) : "N/A",
      normalisedMae: m.normalisedMae !== null ? m.normalisedMae.toFixed(4) : "N/A",
      meanAiMarks: m.meanAiMarks !== null ? m.meanAiMarks.toFixed(2) : "N/A",
      meanTeacherMarks: m.meanTeacherMarks !== null ? m.meanTeacherMarks.toFixed(2) : "N/A",
      teacherModificationRate: m.teacherModificationRate !== null
        ? (m.teacherModificationRate * 100).toFixed(1) + "%"
        : "N/A",
    })
  );

  if (rows.length === 0) {
    return "language,sampleCount,mae,rmse,normalisedMae,meanAiMarks,meanTeacherMarks,teacherModificationRate\r\n(no data)\r\n";
  }

  return toCsv(rows, [
    "language", "sampleCount", "mae", "rmse", "normalisedMae",
    "meanAiMarks", "meanTeacherMarks", "teacherModificationRate",
  ]);
}

export async function exportOcrCsv(
  actorRole: Role,
  filters: { from?: string; to?: string; language?: string }
): Promise<string> {
  requireResearchAccess(actorRole);

  const metrics = await getOcrMetrics(actorRole, filters);

  const rows: Record<string, unknown>[] = metrics.cerWerMetrics.map((m) => ({
    language: m.language,
    ocrEngine: m.ocrEngine,
    sampleCount: m.sampleCount,
    avgCER: m.avgCER !== null ? m.avgCER.toFixed(4) : "N/A (no ground truth)",
    avgWER: m.avgWER !== null ? m.avgWER.toFixed(4) : "N/A (no ground truth)",
    minCER: m.minCER !== null ? m.minCER.toFixed(4) : "N/A",
    maxCER: m.maxCER !== null ? m.maxCER.toFixed(4) : "N/A",
  }));

  if (rows.length === 0) {
    return "language,ocrEngine,sampleCount,avgCER,avgWER,minCER,maxCER\r\n(no ground truth data available)\r\n";
  }

  return toCsv(rows, ["language", "ocrEngine", "sampleCount", "avgCER", "avgWER", "minCER", "maxCER"]);
}
