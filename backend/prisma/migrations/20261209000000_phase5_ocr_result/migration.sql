-- CreateEnum
CREATE TYPE "OcrEngine" AS ENUM ('PADDLEOCR', 'TESSERACT', 'TROCR', 'CUSTOM');

-- CreateTable
CREATE TABLE "ocr_results" (
    "id" TEXT NOT NULL,
    "answerSheetPageId" TEXT NOT NULL,
    "rawText" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "ocrEngine" "OcrEngine" NOT NULL,
    "languageDetected" VARCHAR(50),
    "processingTimeMs" INTEGER NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ocr_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ocr_results_answerSheetPageId_idx" ON "ocr_results"("answerSheetPageId");

-- CreateIndex
CREATE INDEX "ocr_results_ocrEngine_idx" ON "ocr_results"("ocrEngine");

-- CreateIndex
CREATE INDEX "ocr_results_languageDetected_idx" ON "ocr_results"("languageDetected");

-- AddForeignKey
ALTER TABLE "ocr_results" ADD CONSTRAINT "ocr_results_answerSheetPageId_fkey" FOREIGN KEY ("answerSheetPageId") REFERENCES "answer_sheet_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
