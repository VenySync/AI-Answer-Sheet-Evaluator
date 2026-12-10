/**
 * Results Service — Phase 8
 *
 * Publication workflow:
 *   APPROVED TeacherReview → publish → PublishedResult (PUBLISHED)
 *                          → withdraw → PublishedResult (WITHDRAWN)
 *
 * Invariants:
 *   - Only APPROVED reviews can be published.
 *   - Rejected reviews CANNOT be published.
 *   - Duplicate publication returns 409.
 *   - Students only see PUBLISHED results for their own exams.
 *   - Unpublished / withdrawn results are invisible to students.
 *   - Original AI scores and teacher review audit are never modified.
 */
import { prisma } from "../../config/database";
import { logger } from "../../utils/logger";
import { Role } from "@prisma/client";
import {
  PublishResultBody,
  WithdrawResultBody,
  StudentResultsQuery,
  PendingPublicationQuery,
} from "./results.validators";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function notFound(msg = "Result not found."): never {
  const e = new Error(msg); (e as { statusCode?: number }).statusCode = 404; throw e;
}
function forbidden(msg: string): never {
  const e = new Error(msg); (e as { statusCode?: number }).statusCode = 403; throw e;
}
function conflict(msg: string): never {
  const e = new Error(msg); (e as { statusCode?: number }).statusCode = 409; throw e;
}
function bad(msg: string, code = 400): never {
  const e = new Error(msg); (e as { statusCode?: number }).statusCode = code; throw e;
}

/** Calculate percentage safely (avoid divide-by-zero). */
function calcPercentage(approved: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.round((approved / max) * 10000) / 100);
}

// ─── Publish ──────────────────────────────────────────────────────────────────

/**
 * Publish a result from an APPROVED TeacherReview.
 * Snapshots approved question marks at publication time.
 */
export async function publishResult(
  reviewId: string,
  body: PublishResultBody,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can publish results.");
  }

  const review = await prisma.teacherReview.findUnique({
    where: { id: reviewId },
    include: {
      answerSheet: {
        include: {
          exam: { select: { id: true, maxMarks: true } },
        },
      },
      criterionMarks: {
        include: {
          question: { select: { id: true, questionNumber: true, questionText: true, marks: true } },
        },
      },
      publishedResult: true,
    },
  });

  if (!review) notFound("Review not found.");
  if (review.status !== "APPROVED") {
    bad(
      `Only APPROVED reviews can be published. Current status: ${review.status}.`,
      422
    );
  }
  if (review.publishedResult?.status === "PUBLISHED") {
    conflict("This result is already published.");
  }
  if (review.publishedResult?.status === "WITHDRAWN") {
    conflict(
      "This result was withdrawn. Use the re-publish endpoint to restore it."
    );
  }

  const approvedTotal = Number(review.totalApprovedMarks ?? 0);
  const maxMarks = Number(review.answerSheet.exam.maxMarks);
  const percentage = calcPercentage(approvedTotal, maxMarks);

  // Group criterion marks by question → aggregate per-question approved marks
  const questionTotals = new Map<string, { approved: number; max: number; number: number; text: string }>();
  for (const mark of review.criterionMarks) {
    const q = mark.question;
    const existing = questionTotals.get(q.id) ?? { approved: 0, max: 0, number: q.questionNumber, text: q.questionText };
    existing.approved += Number(mark.approvedMarks);
    existing.max += Number(mark.maxMarks);
    questionTotals.set(q.id, existing);
  }

  const result = await prisma.$transaction(async (tx) => {
    const pr = await tx.publishedResult.create({
      data: {
        answerSheetId: review.answerSheetId,
        reviewId: review.id,
        studentId: review.answerSheet.studentId,
        examId: review.answerSheet.examId,
        status: "PUBLISHED",
        approvedMarks: approvedTotal,
        maxMarks,
        percentage,
        grade: body.grade ?? null,
        studentFeedback: body.studentFeedback ?? null,
        publishedById: actorId,
        publishedAt: new Date(),
      },
    });

    // Snapshot per-question marks
    for (const [questionId, data] of questionTotals.entries()) {
      await tx.publishedQuestionMark.create({
        data: {
          resultId: pr.id,
          questionId,
          questionNumber: data.number,
          questionText: data.text,
          approvedMarks: Math.min(data.approved, data.max), // cap at max
          maxMarks: data.max,
        },
      });
    }

    return pr;
  });

  logger.info("Result %s published for review %s by %s", result.id, reviewId, actorId);
  return getResultDetail(result.id, actorId, actorRole);
}

/**
 * Withdraw a published result.
 * Sets status to WITHDRAWN — not visible to students.
 * Does not delete the record (audit preserved).
 */
export async function withdrawResult(
  resultId: string,
  body: WithdrawResultBody,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can withdraw results.");
  }

  const result = await prisma.publishedResult.findUnique({ where: { id: resultId } });
  if (!result) notFound();
  if (result.status === "WITHDRAWN") bad("Result is already withdrawn.", 409);

  await prisma.publishedResult.update({
    where: { id: resultId },
    data: {
      status: "WITHDRAWN",
      withdrawnById: actorId,
      withdrawnAt: new Date(),
      withdrawReason: body.withdrawReason,
    },
  });

  logger.info("Result %s withdrawn by %s", resultId, actorId);
  return getResultDetail(resultId, actorId, actorRole);
}

/**
 * Update student-visible feedback on a published result.
 * Does not change marks.
 */
export async function updateFeedback(
  resultId: string,
  feedback: string,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can update feedback.");
  }
  const result = await prisma.publishedResult.findUnique({ where: { id: resultId } });
  if (!result) notFound();

  await prisma.publishedResult.update({
    where: { id: resultId },
    data: { studentFeedback: feedback },
  });

  return getResultDetail(resultId, actorId, actorRole);
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Full result detail — teacher/admin sees everything; students see limited view. */
export async function getResultDetail(
  resultId: string,
  actorId: string,
  actorRole: Role
) {
  const result = await prisma.publishedResult.findUnique({
    where: { id: resultId },
    include: {
      exam: { select: { id: true, title: true, language: true, academicYear: true, maxMarks: true } },
      student: { select: { id: true, fullName: true, email: true } },
      publishedBy: { select: { id: true, fullName: true } },
      withdrawnBy: { select: { id: true, fullName: true } },
      questionMarks: { orderBy: { questionNumber: "asc" } },
      review: { select: { id: true, status: true, totalApprovedMarks: true } },
    },
  });

  if (!result) notFound();

  // Students can only see their own PUBLISHED results
  if (actorRole === Role.STUDENT) {
    if (result.studentId !== actorId) forbidden("You cannot access another student's result.");
    if (result.status !== "PUBLISHED") notFound("Result not found.");
  }

  const isStudent = actorRole === Role.STUDENT;

  return {
    id: result.id,
    status: result.status,
    exam: result.exam,
    student: isStudent ? undefined : result.student,
    studentId: result.studentId,
    approvedMarks: Number(result.approvedMarks),
    maxMarks: Number(result.maxMarks),
    percentage: Number(result.percentage),
    grade: result.grade,
    studentFeedback: result.studentFeedback,
    publishedAt: result.publishedAt,
    publishedBy: isStudent ? undefined : result.publishedBy,
    withdrawnAt: isStudent ? undefined : result.withdrawnAt,
    withdrawnBy: isStudent ? undefined : result.withdrawnBy,
    withdrawReason: isStudent ? undefined : result.withdrawReason,
    questionMarks: result.questionMarks.map((q) => ({
      questionId: q.questionId,
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      approvedMarks: Number(q.approvedMarks),
      maxMarks: Number(q.maxMarks),
    })),
    // Teacher/admin-only fields
    reviewId: isStudent ? undefined : result.reviewId,
    createdAt: result.createdAt,
    updatedAt: result.updatedAt,
  };
}

/** List a student's own published results. */
export async function listStudentResults(
  query: StudentResultsQuery,
  studentId: string
) {
  const { page, limit, examId, search } = query;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {
    studentId,
    status: "PUBLISHED",
    ...(examId && { examId }),
    ...(search && {
      exam: {
        title: { contains: search, mode: "insensitive" },
      },
    }),
  };

  const [results, total] = await Promise.all([
    prisma.publishedResult.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip,
      take: limit,
      include: {
        exam: { select: { id: true, title: true, language: true, academicYear: true, maxMarks: true } },
      },
    }),
    prisma.publishedResult.count({ where }),
  ]);

  return {
    results: results.map((r) => ({
      id: r.id,
      status: r.status,
      exam: r.exam,
      approvedMarks: Number(r.approvedMarks),
      maxMarks: Number(r.maxMarks),
      percentage: Number(r.percentage),
      grade: r.grade,
      publishedAt: r.publishedAt,
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * List approved reviews pending publication (teacher/admin).
 * Returns TeacherReview records with APPROVED status and no published result yet.
 */
export async function listPendingPublication(
  query: PendingPublicationQuery,
  actorId: string,
  actorRole: Role
) {
  if (actorRole === Role.STUDENT || actorRole === Role.RESEARCHER) {
    forbidden("Only teachers and admins can view pending publications.");
  }

  const { page, limit, examId } = query;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {
    status: "APPROVED",
    publishedResult: null,  // no published result yet
    ...(examId && { answerSheet: { examId } }),
  };

  const [reviews, total] = await Promise.all([
    prisma.teacherReview.findMany({
      where,
      orderBy: { reviewedAt: "desc" },
      skip,
      take: limit,
      include: {
        answerSheet: {
          include: {
            exam: { select: { id: true, title: true, academicYear: true, language: true, maxMarks: true } },
            student: { select: { id: true, fullName: true, email: true } },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.teacherReview.count({ where }),
  ]);

  return {
    pending: reviews.map((r) => ({
      reviewId: r.id,
      status: r.status,
      totalApprovedMarks: Number(r.totalApprovedMarks),
      totalAiMarks: Number(r.totalAiMarks),
      reviewedAt: r.reviewedAt,
      reviewedBy: r.reviewedBy,
      exam: r.answerSheet.exam,
      student: r.answerSheet.student,
      answerSheetId: r.answerSheetId,
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * List all published results (teacher/admin view).
 */
export async function listAllResults(
  query: PendingPublicationQuery,
  actorId: string,
  actorRole: Role
) {
  if (actorRole === Role.STUDENT || actorRole === Role.RESEARCHER) {
    forbidden("Access denied.");
  }
  const { page, limit, examId } = query;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {
    ...(examId && { examId }),
  };

  const [results, total] = await Promise.all([
    prisma.publishedResult.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip,
      take: limit,
      include: {
        exam: { select: { id: true, title: true, academicYear: true } },
        student: { select: { id: true, fullName: true, email: true } },
        publishedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.publishedResult.count({ where }),
  ]);

  return {
    results: results.map((r) => ({
      id: r.id,
      status: r.status,
      approvedMarks: Number(r.approvedMarks),
      maxMarks: Number(r.maxMarks),
      percentage: Number(r.percentage),
      grade: r.grade,
      publishedAt: r.publishedAt,
      exam: r.exam,
      student: r.student,
      publishedBy: r.publishedBy,
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}
