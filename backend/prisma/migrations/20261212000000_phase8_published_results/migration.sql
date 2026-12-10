-- Phase 8: Student Results & Feedback
-- Creates the published_results and published_question_marks tables.
-- Only APPROVED TeacherReview records can be published.

-- Enum: ResultStatus
CREATE TYPE "ResultStatus" AS ENUM (
  'PUBLISHED',
  'WITHDRAWN'
);

-- Table: published_results
-- One record per answer sheet. Immutable once published.
-- publishedById records who triggered publication (audit).
CREATE TABLE "published_results" (
    "id"              TEXT NOT NULL,
    "answerSheetId"   TEXT NOT NULL,
    "reviewId"        TEXT NOT NULL,
    "studentId"       TEXT NOT NULL,
    "examId"          TEXT NOT NULL,
    "status"          "ResultStatus" NOT NULL DEFAULT 'PUBLISHED',
    "approvedMarks"   DECIMAL(8,2) NOT NULL,
    "maxMarks"        DECIMAL(8,2) NOT NULL,
    "percentage"      DECIMAL(5,2) NOT NULL,
    "grade"           VARCHAR(20),
    "studentFeedback" TEXT,
    "publishedById"   TEXT NOT NULL,
    "publishedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnById"   TEXT,
    "withdrawnAt"     TIMESTAMP(3),
    "withdrawReason"  TEXT,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL,

    CONSTRAINT "published_results_pkey" PRIMARY KEY ("id")
);

-- One published result per answer sheet (prevent duplicates)
CREATE UNIQUE INDEX "published_results_answerSheetId_key" ON "published_results"("answerSheetId");
CREATE UNIQUE INDEX "published_results_reviewId_key"      ON "published_results"("reviewId");

CREATE INDEX "published_results_studentId_idx" ON "published_results"("studentId");
CREATE INDEX "published_results_examId_idx"    ON "published_results"("examId");
CREATE INDEX "published_results_status_idx"    ON "published_results"("status");

-- Table: published_question_marks
-- Per-question approved mark snapshot. Immutable after publication.
CREATE TABLE "published_question_marks" (
    "id"            TEXT NOT NULL,
    "resultId"      TEXT NOT NULL,
    "questionId"    TEXT NOT NULL,
    "questionNumber" INTEGER NOT NULL,
    "questionText"  TEXT NOT NULL,
    "approvedMarks" DECIMAL(8,2) NOT NULL,
    "maxMarks"      DECIMAL(8,2) NOT NULL,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "published_question_marks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "published_question_marks_resultId_idx" ON "published_question_marks"("resultId");
CREATE UNIQUE INDEX "published_question_marks_resultId_questionId_key"
    ON "published_question_marks"("resultId", "questionId");

-- FKs
ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_answerSheetId_fkey"
  FOREIGN KEY ("answerSheetId") REFERENCES "answer_sheets"("id") ON DELETE CASCADE;

ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_reviewId_fkey"
  FOREIGN KEY ("reviewId") REFERENCES "teacher_reviews"("id") ON DELETE CASCADE;

ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE;

ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_examId_fkey"
  FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE CASCADE;

ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_publishedById_fkey"
  FOREIGN KEY ("publishedById") REFERENCES "users"("id") ON DELETE CASCADE;

ALTER TABLE "published_results"
  ADD CONSTRAINT "published_results_withdrawnById_fkey"
  FOREIGN KEY ("withdrawnById") REFERENCES "users"("id") ON DELETE SET NULL;

ALTER TABLE "published_question_marks"
  ADD CONSTRAINT "published_question_marks_resultId_fkey"
  FOREIGN KEY ("resultId") REFERENCES "published_results"("id") ON DELETE CASCADE;

ALTER TABLE "published_question_marks"
  ADD CONSTRAINT "published_question_marks_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE;
