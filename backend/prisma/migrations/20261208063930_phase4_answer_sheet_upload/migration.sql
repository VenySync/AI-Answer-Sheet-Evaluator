-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateTable
CREATE TABLE "answer_sheets" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "originalFilename" VARCHAR(500) NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "fileSizeBytes" BIGINT NOT NULL,
    "pageCount" INTEGER,
    "uploadStatus" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "answer_sheets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_sheet_pages" (
    "id" TEXT NOT NULL,
    "answerSheetId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "storageKey" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "answer_sheet_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "answer_sheets_storageKey_key" ON "answer_sheets"("storageKey");

-- CreateIndex
CREATE INDEX "answer_sheets_studentId_idx" ON "answer_sheets"("studentId");

-- CreateIndex
CREATE INDEX "answer_sheets_examId_idx" ON "answer_sheets"("examId");

-- CreateIndex
CREATE INDEX "answer_sheets_uploadStatus_idx" ON "answer_sheets"("uploadStatus");

-- CreateIndex
CREATE UNIQUE INDEX "answer_sheets_studentId_examId_key" ON "answer_sheets"("studentId", "examId");

-- CreateIndex
CREATE UNIQUE INDEX "answer_sheet_pages_storageKey_key" ON "answer_sheet_pages"("storageKey");

-- CreateIndex
CREATE INDEX "answer_sheet_pages_answerSheetId_idx" ON "answer_sheet_pages"("answerSheetId");

-- CreateIndex
CREATE UNIQUE INDEX "answer_sheet_pages_answerSheetId_pageNumber_key" ON "answer_sheet_pages"("answerSheetId", "pageNumber");

-- AddForeignKey
ALTER TABLE "answer_sheets" ADD CONSTRAINT "answer_sheets_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_sheets" ADD CONSTRAINT "answer_sheets_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_sheet_pages" ADD CONSTRAINT "answer_sheet_pages_answerSheetId_fkey" FOREIGN KEY ("answerSheetId") REFERENCES "answer_sheets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
