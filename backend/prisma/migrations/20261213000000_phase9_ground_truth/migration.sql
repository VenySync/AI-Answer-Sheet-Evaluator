-- Phase 9: Research Dashboard & Metrics
--
-- Adds GroundTruthTranscript: verified human transcriptions for OCR pages.
-- CER and WER are computed ONLY when this table has an entry for a given page.
-- Without ground truth, metrics are reported as null (not zero, not fabricated).

CREATE TABLE "ground_truth_transcripts" (
    "id"              TEXT NOT NULL,
    "answerSheetPageId" TEXT NOT NULL,
    "language"        TEXT NOT NULL DEFAULT 'ENGLISH',  -- ENGLISH / TAMIL / SINHALA
    "transcribedText" TEXT NOT NULL,                    -- verified human transcription
    "transcribedById" TEXT NOT NULL,                    -- researcher who verified it
    "notes"           TEXT,
    "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"       TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ground_truth_transcripts_pkey" PRIMARY KEY ("id")
);

-- One ground truth per page
CREATE UNIQUE INDEX "ground_truth_transcripts_pageId_key" ON "ground_truth_transcripts"("answerSheetPageId");
CREATE INDEX "ground_truth_transcripts_language_idx" ON "ground_truth_transcripts"("language");
CREATE INDEX "ground_truth_transcripts_transcribedById_idx" ON "ground_truth_transcripts"("transcribedById");

ALTER TABLE "ground_truth_transcripts"
  ADD CONSTRAINT "ground_truth_transcripts_pageId_fkey"
  FOREIGN KEY ("answerSheetPageId") REFERENCES "answer_sheet_pages"("id") ON DELETE CASCADE;

ALTER TABLE "ground_truth_transcripts"
  ADD CONSTRAINT "ground_truth_transcripts_transcribedById_fkey"
  FOREIGN KEY ("transcribedById") REFERENCES "users"("id") ON DELETE CASCADE;
