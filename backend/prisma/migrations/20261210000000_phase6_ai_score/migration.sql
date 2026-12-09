-- Add EvaluationStatus enum
CREATE TYPE "EvaluationStatus" AS ENUM (
  'NOT_STARTED',
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'FAILED'
);

-- Add evaluationStatus column to answer_sheets
ALTER TABLE "answer_sheets"
  ADD COLUMN "evaluationStatus" "EvaluationStatus" NOT NULL DEFAULT 'NOT_STARTED';

-- CreateIndex for evaluationStatus
CREATE INDEX "answer_sheets_evaluationStatus_idx" ON "answer_sheets"("evaluationStatus");

-- CreateTable AiScore
CREATE TABLE "ai_scores" (
    "id"               TEXT NOT NULL,
    "answerSheetId"    TEXT NOT NULL,
    "questionId"       TEXT NOT NULL,
    "criterionId"      TEXT,
    "studentText"      TEXT NOT NULL,
    "referenceText"    TEXT NOT NULL,
    "similarityScore"  DOUBLE PRECISION NOT NULL,
    "awardedMarks"     DECIMAL(8,2) NOT NULL,
    "maxMarks"         DECIMAL(8,2) NOT NULL,
    "rationale"        TEXT,
    "modelUsed"        VARCHAR(100) NOT NULL,
    "processingTimeMs" INTEGER NOT NULL,
    "metadata"         JSONB,
    "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"        TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_scores_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "ai_scores_answerSheetId_idx" ON "ai_scores"("answerSheetId");
CREATE INDEX "ai_scores_questionId_idx"    ON "ai_scores"("questionId");
CREATE INDEX "ai_scores_criterionId_idx"   ON "ai_scores"("criterionId");

-- FK: answerSheet
ALTER TABLE "ai_scores"
  ADD CONSTRAINT "ai_scores_answerSheetId_fkey"
  FOREIGN KEY ("answerSheetId") REFERENCES "answer_sheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- FK: question
ALTER TABLE "ai_scores"
  ADD CONSTRAINT "ai_scores_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- FK: criterion (nullable)
ALTER TABLE "ai_scores"
  ADD CONSTRAINT "ai_scores_criterionId_fkey"
  FOREIGN KEY ("criterionId") REFERENCES "marking_criteria"("id") ON DELETE SET NULL ON UPDATE CASCADE;
