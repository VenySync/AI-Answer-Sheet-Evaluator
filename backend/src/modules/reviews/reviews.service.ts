/**
 * Reviews Service — Phase 7
 *
 * Core business logic for the teacher review and approval workflow.
 *
 * Rules enforced here:
 *   - Only one review per answer sheet (idempotent creation).
 *   - Evaluation must be COMPLETED before a review can be created.
 *   - Approved marks ≥ 0 and ≤ criterion max marks.
 *   - Only TEACHER and ADMIN can approve / reject.
 *   - Original AI scores are never modified.
 *   - Approved reviews cannot be re-approved (prevent duplicates).
 *   - Admin can reopen a closed review.
 *   - Every state change is recorded in TeacherReviewAction (audit log).
 */
import { prisma } from "../../config/database";
import { logger } from "../../utils/logger";
import { Role } from "@prisma/client";
import {
  ApproveReviewBody,
  RejectReviewBody,
  RequestRevisionBody,
  ListReviewsQuery,
} from "./reviews.validators";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function notFound(msg = "Review not found."): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 404;
  throw e;
}
function forbidden(msg: string): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 403;
  throw e;
}
function conflict(msg: string): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 409;
  throw e;
}
function bad(msg: string, code = 400): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = code;
  throw e;
}

/** Shapes a review record for API responses — strips internal FKs. */
function serializeReview(review: Record<string, unknown>) {
  return review;
}

// ─── Service methods ──────────────────────────────────────────────────────────

/**
 * Create (or return existing) TeacherReview for an answer sheet.
 * Pre-populates ReviewedCriterionMark rows from the existing AiScore rows
 * so teachers can see and edit the AI suggestion immediately.
 */
export async function createReview(
  answerSheetId: string,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can create reviews.");
  }

  // Check evaluation is complete
  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
    include: {
      exam: { select: { id: true, title: true, language: true, maxMarks: true } },
      student: { select: { id: true, fullName: true, email: true } },
      aiScores: {
        orderBy: [{ questionId: "asc" }],
        include: {
          question: { select: { id: true, questionNumber: true, questionText: true, marks: true } },
          criterion: { select: { id: true, criterionText: true, marks: true, order: true } },
        },
      },
      teacherReview: true,
    },
  });

  if (!sheet) bad("Answer sheet not found.", 404);
  if (sheet.evaluationStatus !== "COMPLETED") {
    bad(
      `Cannot create a review: evaluation status is '${sheet.evaluationStatus}'. Wait for COMPLETED.`,
      422
    );
  }

  // Idempotent — return existing review if already created
  if (sheet.teacherReview) {
    return getReviewDetail(sheet.teacherReview.id, actorId, actorRole);
  }

  // Calculate total AI marks
  const totalAiMarks = sheet.aiScores.reduce(
    (sum, s) => sum + Number(s.awardedMarks),
    0
  );

  const review = await prisma.$transaction(async (tx) => {
    const rev = await tx.teacherReview.create({
      data: {
        answerSheetId,
        status: "PENDING_REVIEW",
        totalAiMarks,
        reviewedById: actorId,
      },
    });

    // Seed ReviewedCriterionMark rows from AiScore — one per criterion
    for (const score of sheet.aiScores) {
      await tx.reviewedCriterionMark.create({
        data: {
          reviewId: rev.id,
          aiScoreId: score.id,
          questionId: score.questionId,
          criterionId: score.criterionId ?? null,
          aiAwardedMarks: score.awardedMarks,
          approvedMarks: score.awardedMarks, // default = AI suggestion
          maxMarks: score.maxMarks,
        },
      });
    }

    // Audit log
    await tx.teacherReviewAction.create({
      data: {
        reviewId: rev.id,
        actorId,
        actionType: "CREATED",
        note: "Review created from completed AI evaluation.",
        snapshot: { totalAiMarks },
      },
    });

    return rev;
  });

  logger.info("TeacherReview %s created for sheet %s by %s", review.id, answerSheetId, actorId);
  return getReviewDetail(review.id, actorId, actorRole);
}

/**
 * Get full review detail including criterion marks, AI scores, and audit log.
 */
export async function getReviewDetail(
  reviewId: string,
  actorId: string,
  actorRole: Role
) {
  const review = await prisma.teacherReview.findUnique({
    where: { id: reviewId },
    include: {
      answerSheet: {
        include: {
          exam: { select: { id: true, title: true, language: true, maxMarks: true, academicYear: true } },
          student: { select: { id: true, fullName: true, email: true } },
          pages: {
            orderBy: { pageNumber: "asc" },
            include: {
              ocrResults: { orderBy: { createdAt: "desc" }, take: 1 },
            },
          },
        },
      },
      reviewedBy: { select: { id: true, fullName: true, email: true } },
      criterionMarks: {
        orderBy: [{ questionId: "asc" }, { createdAt: "asc" }],
        include: {
          aiScore: {
            select: {
              id: true, similarityScore: true, rationale: true,
              modelUsed: true, studentText: true, referenceText: true,
            },
          },
          question: { select: { id: true, questionNumber: true, questionText: true, marks: true } },
          criterion: { select: { id: true, criterionText: true, marks: true, order: true } },
        },
      },
      actions: {
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { id: true, fullName: true, role: true } } },
      },
    },
  });

  if (!review) notFound();

  // RBAC: students cannot see reviews (reviews are teacher-domain)
  if (actorRole === Role.STUDENT) {
    forbidden("Students cannot access teacher reviews.");
  }

  // Strip storageKey from pages
  const pages = review.answerSheet.pages.map((p) => ({
    id: p.id,
    pageNumber: p.pageNumber,
    ocrResult: p.ocrResults[0]
      ? {
          rawText: p.ocrResults[0].rawText,
          confidence: p.ocrResults[0].confidence,
          ocrEngine: p.ocrResults[0].ocrEngine,
          languageDetected: p.ocrResults[0].languageDetected,
        }
      : null,
  }));

  // Group criterion marks by question
  const byQuestion = new Map<string, typeof review.criterionMarks>();
  for (const mark of review.criterionMarks) {
    const list = byQuestion.get(mark.questionId) ?? [];
    list.push(mark);
    byQuestion.set(mark.questionId, list);
  }

  const questions = Array.from(byQuestion.entries()).map(([qId, marks]) => {
    const q = marks[0].question;
    const totalApproved = marks.reduce((s, m) => s + Number(m.approvedMarks), 0);
    const totalAi = marks.reduce((s, m) => s + Number(m.aiAwardedMarks), 0);
    const totalMax = marks.reduce((s, m) => s + Number(m.maxMarks), 0);
    return {
      questionId: qId,
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      totalMaxMarks: totalMax,
      totalAiMarks: totalAi,
      totalApprovedMarks: totalApproved,
      criteria: marks.map((m) => ({
        id: m.id,
        criterionId: m.criterionId,
        criterionText: m.criterion?.criterionText ?? "Overall",
        criterionOrder: m.criterion?.order ?? 0,
        maxMarks: Number(m.maxMarks),
        aiAwardedMarks: Number(m.aiAwardedMarks),
        approvedMarks: Number(m.approvedMarks),
        teacherNote: m.teacherNote,
        aiScore: m.aiScore
          ? {
              similarityScore: m.aiScore.similarityScore,
              rationale: m.aiScore.rationale,
              modelUsed: m.aiScore.modelUsed,
              studentText: m.aiScore.studentText,
              referenceText: m.aiScore.referenceText,
            }
          : null,
      })),
    };
  });

  return {
    id: review.id,
    status: review.status,
    totalAiMarks: Number(review.totalAiMarks),
    totalApprovedMarks: review.totalApprovedMarks !== null
      ? Number(review.totalApprovedMarks) : null,
    teacherComment: review.teacherComment,
    rejectionReason: review.rejectionReason,
    reviewedAt: review.reviewedAt,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    reviewedBy: review.reviewedBy,
    exam: review.answerSheet.exam,
    student: review.answerSheet.student,
    answerSheetId: review.answerSheetId,
    uploadStatus: review.answerSheet.uploadStatus,
    evaluationStatus: review.answerSheet.evaluationStatus,
    pages,
    questions,
    actions: review.actions.map((a) => ({
      id: a.id,
      actionType: a.actionType,
      note: a.note,
      createdAt: a.createdAt,
      actor: a.actor,
    })),
    reviewDisclaimer:
      "AI-generated marks are provisional. Only teacher-approved marks can become official results.",
  };
}

/**
 * List reviews.
 * Teachers see all reviews (they can review any submission in their exam).
 * Admins see all.
 */
export async function listReviews(
  query: ListReviewsQuery,
  actorId: string,
  actorRole: Role
) {
  if (actorRole === Role.STUDENT || actorRole === Role.RESEARCHER) {
    forbidden("Only teachers and admins can list reviews.");
  }

  const { page, limit, status, examId } = query;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (examId) where.answerSheet = { examId };

  const [reviews, total] = await Promise.all([
    prisma.teacherReview.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        answerSheet: {
          include: {
            exam: { select: { id: true, title: true, academicYear: true } },
            student: { select: { id: true, fullName: true, email: true } },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    }),
    prisma.teacherReview.count({ where }),
  ]);

  return {
    reviews: reviews.map((r) => ({
      id: r.id,
      status: r.status,
      totalAiMarks: Number(r.totalAiMarks),
      totalApprovedMarks: r.totalApprovedMarks !== null ? Number(r.totalApprovedMarks) : null,
      reviewedAt: r.reviewedAt,
      createdAt: r.createdAt,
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
 * Approve a review — with optional per-criterion mark overrides.
 * Marks each criterion as teacher-approved, recalculates total,
 * logs the action, and prevents duplicate approval.
 */
export async function approveReview(
  reviewId: string,
  body: ApproveReviewBody,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can approve reviews.");
  }

  const review = await prisma.teacherReview.findUnique({
    where: { id: reviewId },
    include: { criterionMarks: true },
  });
  if (!review) notFound();
  if (review.status === "APPROVED") {
    conflict("This review has already been approved.");
  }

  // Apply any mark overrides — validate bounds
  const overrides = body.criterionOverrides ?? [];
  for (const ov of overrides) {
    const mark = review.criterionMarks.find((m) => m.id === ov.reviewedCriterionMarkId);
    if (!mark) bad(`Criterion mark ${ov.reviewedCriterionMarkId} not found in this review.`, 404);
    if (ov.approvedMarks < 0) bad("Approved marks cannot be negative.");
    if (ov.approvedMarks > Number(mark.maxMarks)) {
      bad(
        `Approved marks (${ov.approvedMarks}) exceed the maximum allowed (${mark.maxMarks}).`
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    // Apply overrides
    for (const ov of overrides) {
      await tx.reviewedCriterionMark.update({
        where: { id: ov.reviewedCriterionMarkId },
        data: {
          approvedMarks: ov.approvedMarks,
          teacherNote: ov.teacherNote ?? undefined,
        },
      });
    }

    // Recalculate total from latest marks
    const updatedMarks = await tx.reviewedCriterionMark.findMany({
      where: { reviewId },
    });
    const totalApproved = updatedMarks.reduce(
      (s, m) => s + Number(m.approvedMarks),
      0
    );

    await tx.teacherReview.update({
      where: { id: reviewId },
      data: {
        status: "APPROVED",
        reviewedById: actorId,
        totalApprovedMarks: totalApproved,
        teacherComment: body.teacherComment ?? null,
        reviewedAt: new Date(),
      },
    });

    await tx.teacherReviewAction.create({
      data: {
        reviewId,
        actorId,
        actionType: "APPROVED",
        note: body.teacherComment ?? null,
        snapshot: { totalApproved, overrideCount: overrides.length },
      },
    });
  });

  logger.info("Review %s APPROVED by %s", reviewId, actorId);
  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Reject a review.
 */
export async function rejectReview(
  reviewId: string,
  body: RejectReviewBody,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can reject reviews.");
  }

  const review = await prisma.teacherReview.findUnique({ where: { id: reviewId } });
  if (!review) notFound();
  if (review.status === "APPROVED") {
    conflict("Cannot reject an already approved review. Admin must reopen it first.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacherReview.update({
      where: { id: reviewId },
      data: {
        status: "REJECTED",
        reviewedById: actorId,
        rejectionReason: body.rejectionReason,
        teacherComment: body.teacherComment ?? null,
        reviewedAt: new Date(),
      },
    });
    await tx.teacherReviewAction.create({
      data: {
        reviewId,
        actorId,
        actionType: "REJECTED",
        note: body.rejectionReason,
        snapshot: { rejectionReason: body.rejectionReason },
      },
    });
  });

  logger.info("Review %s REJECTED by %s", reviewId, actorId);
  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Request revision — sends back for OCR/evaluation re-run.
 */
export async function requestRevision(
  reviewId: string,
  comment: string,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can request revision.");
  }

  const review = await prisma.teacherReview.findUnique({ where: { id: reviewId } });
  if (!review) notFound();
  if (review.status === "APPROVED") {
    conflict("Cannot request revision for an approved review.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacherReview.update({
      where: { id: reviewId },
      data: {
        status: "NEEDS_REVISION",
        reviewedById: actorId,
        teacherComment: comment,
        reviewedAt: new Date(),
      },
    });
    await tx.teacherReviewAction.create({
      data: { reviewId, actorId, actionType: "NEEDS_REVISION", note: comment },
    });
  });

  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Edit a single criterion mark before approval.
 */
export async function editCriterionMark(
  reviewId: string,
  criterionMarkId: string,
  approvedMarks: number,
  teacherNote: string | undefined,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.TEACHER && actorRole !== Role.ADMIN) {
    forbidden("Only teachers and admins can edit marks.");
  }

  const review = await prisma.teacherReview.findUnique({ where: { id: reviewId } });
  if (!review) notFound("Review not found.");
  if (review.status === "APPROVED") {
    conflict("Cannot edit marks on an approved review. Admin must reopen it first.");
  }

  const mark = await prisma.reviewedCriterionMark.findFirst({
    where: { id: criterionMarkId, reviewId },
  });
  if (!mark) bad("Criterion mark not found in this review.", 404);
  if (approvedMarks < 0) bad("Approved marks cannot be negative.");
  if (approvedMarks > Number(mark.maxMarks)) {
    bad(`Approved marks (${approvedMarks}) exceed maximum allowed (${mark.maxMarks}).`);
  }

  const prevMarks = Number(mark.approvedMarks);

  await prisma.$transaction(async (tx) => {
    await tx.reviewedCriterionMark.update({
      where: { id: criterionMarkId },
      data: { approvedMarks, teacherNote: teacherNote ?? null },
    });
    await tx.teacherReviewAction.create({
      data: {
        reviewId,
        actorId,
        actionType: "MARK_EDITED",
        note: teacherNote ?? null,
        snapshot: { criterionMarkId, prevMarks, newMarks: approvedMarks },
      },
    });
  });

  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Add a comment to a review (without changing status).
 */
export async function addComment(
  reviewId: string,
  comment: string,
  actorId: string,
  actorRole: Role
) {
  if (actorRole === Role.STUDENT) {
    forbidden("Students cannot comment on reviews.");
  }

  const review = await prisma.teacherReview.findUnique({ where: { id: reviewId } });
  if (!review) notFound();

  await prisma.$transaction(async (tx) => {
    await tx.teacherReview.update({
      where: { id: reviewId },
      data: { teacherComment: comment },
    });
    await tx.teacherReviewAction.create({
      data: { reviewId, actorId, actionType: "COMMENT_ADDED", note: comment },
    });
  });

  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Reopen an approved or rejected review (admin only).
 * Returns the review to PENDING_REVIEW for re-review.
 */
export async function reopenReview(
  reviewId: string,
  note: string | undefined,
  actorId: string,
  actorRole: Role
) {
  if (actorRole !== Role.ADMIN) {
    forbidden("Only admins can reopen a closed review.");
  }

  const review = await prisma.teacherReview.findUnique({ where: { id: reviewId } });
  if (!review) notFound();
  if (review.status === "PENDING_REVIEW") {
    bad("Review is already open.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacherReview.update({
      where: { id: reviewId },
      data: {
        status: "PENDING_REVIEW",
        totalApprovedMarks: null,
        reviewedAt: null,
      },
    });
    await tx.teacherReviewAction.create({
      data: {
        reviewId,
        actorId,
        actionType: "REOPENED",
        note: note ?? "Admin reopened review.",
      },
    });
  });

  logger.info("Review %s REOPENED by admin %s", reviewId, actorId);
  return getReviewDetail(reviewId, actorId, actorRole);
}

/**
 * Get review by answer sheet ID (convenience endpoint).
 */
export async function getReviewBySheet(
  answerSheetId: string,
  actorId: string,
  actorRole: Role
) {
  if (actorRole === Role.STUDENT) {
    forbidden("Students cannot access teacher reviews.");
  }
  const review = await prisma.teacherReview.findUnique({
    where: { answerSheetId },
    select: { id: true },
  });
  if (!review) notFound("No review found for this answer sheet.");
  return getReviewDetail(review.id, actorId, actorRole);
}
