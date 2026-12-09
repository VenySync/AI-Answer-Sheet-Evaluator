-- CreateEnum: TeacherReviewStatus
CREATE TYPE "TeacherReviewStatus" AS ENUM (
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'NEEDS_REVISION'
);

-- CreateEnum: ReviewActionType
CREATE TYPE "ReviewActionType" AS ENUM (
  'CREATED',
  'APPROVED',
  'REJECTED',
  'NEEDS_REVISION',
  'MARK_EDITED',
  'COMMENT_ADDED',
  'REOPENED'
);

-- CreateTable: teacher_reviews
-- One review per answer sheet.
-- Original AI scores are NEVER modified.
-- Teacher edits live in reviewed_criterion_marks only.
CREATE TABLE "teacher_reviews" (
    "id"                 TEXT NOT NULL,
    "answerSheetId"      TEXT NOT NULL,
    "reviewedById"       TEXT,
    "status"             "TeacherReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "totalAiMarks"       DECIMAL(8,2) NOT NULL,
    "totalApprovedMarks" DECIMAL(8,2),
    "teacherComment"     TEXT,
    "rejectionReason"    TEXT,
    "reviewedAt"         TIMESTAMP(3),
    "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"          TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "teacher_reviews_answerSheetId_key" ON "teacher_reviews"("answerSheetId");
CREATE INDEX "teacher_reviews_status_idx"        ON "teacher_reviews"("status");
CREATE INDEX "teacher_reviews_reviewedById_idx"  ON "teacher_reviews"("reviewedById");

-- CreateTable: reviewed_criterion_marks
CREATE TABLE "reviewed_criterion_marks" (
    "id"             TEXT NOT NULL,
    "reviewId"       TEXT NOT NULL,
    "aiScoreId"      TEXT,
    "questionId"     TEXT NOT NULL,
    "criterionId"    TEXT,
    "aiAwardedMarks" DECIMAL(8,2) NOT NULL,
    "approvedMarks"  DECIMAL(8,2) NOT NULL,
    "maxMarks"       DECIMAL(8,2) NOT NULL,
    "teacherNote"    TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviewed_criterion_marks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "reviewed_criterion_marks_reviewId_idx"  ON "reviewed_criterion_marks"("reviewId");
CREATE INDEX "reviewed_criterion_marks_aiScoreId_idx" ON "reviewed_criterion_marks"("aiScoreId");

-- CreateTable: teacher_review_actions (immutable audit log)
CREATE TABLE "teacher_review_actions" (
    "id"         TEXT NOT NULL,
    "reviewId"   TEXT NOT NULL,
    "actorId"    TEXT NOT NULL,
    "actionType" "ReviewActionType" NOT NULL,
    "note"       TEXT,
    "snapshot"   JSONB,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teacher_review_actions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "teacher_review_actions_reviewId_idx" ON "teacher_review_actions"("reviewId");
CREATE INDEX "teacher_review_actions_actorId_idx"  ON "teacher_review_actions"("actorId");

-- FKs
ALTER TABLE "teacher_reviews"
  ADD CONSTRAINT "teacher_reviews_answerSheetId_fkey"
  FOREIGN KEY ("answerSheetId") REFERENCES "answer_sheets"("id") ON DELETE CASCADE;

ALTER TABLE "teacher_reviews"
  ADD CONSTRAINT "teacher_reviews_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL;

ALTER TABLE "reviewed_criterion_marks"
  ADD CONSTRAINT "reviewed_criterion_marks_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "teacher_reviews"("id") ON DELETE CASCADE;

ALTER TABLE "reviewed_criterion_marks"
  ADD CONSTRAINT "reviewed_criterion_marks_aiScoreId_fkey"
  FOREIGN KEY ("aiScoreId") REFERENCES "ai_scores"("id") ON DELETE SET NULL;

ALTER TABLE "reviewed_criterion_marks"
  ADD CONSTRAINT "reviewed_criterion_marks_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE;

ALTER TABLE "reviewed_criterion_marks"
  ADD CONSTRAINT "reviewed_criterion_marks_criterionId_fkey"
  FOREIGN KEY ("criterionId") REFERENCES "marking_criteria"("id") ON DELETE SET NULL;

ALTER TABLE "teacher_review_actions"
  ADD CONSTRAINT "teacher_review_actions_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "teacher_reviews"("id") ON DELETE CASCADE;

ALTER TABLE "teacher_review_actions"
  ADD CONSTRAINT "teacher_review_actions_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE;
