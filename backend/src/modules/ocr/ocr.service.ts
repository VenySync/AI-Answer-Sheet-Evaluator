/**
 * OCR Service — Phase 5
 *
 * Retrieves OCR results for a given answer sheet.
 * Enforces the same RBAC rules as the answer-sheet module:
 *   - Students can only view their own sheets.
 *   - Teachers and Admins can view any sheet.
 */
import { prisma } from "../../config/database";
import { Role } from "@prisma/client";

function notFound(msg = "Answer sheet not found."): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 404;
  throw e;
}

function forbidden(msg = "You do not have permission to view this answer sheet."): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = 403;
  throw e;
}

/** Full OCR detail for a single answer sheet — pages with OCR results */
export async function getOcrResults(
  answerSheetId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id: answerSheetId },
    include: {
      exam: { select: { id: true, title: true, language: true, academicYear: true } },
      student: { select: { id: true, fullName: true, email: true } },
      pages: {
        orderBy: { pageNumber: "asc" },
        include: {
          ocrResults: {
            orderBy: { createdAt: "desc" },
            take: 1, // most recent OCR run per page
          },
        },
      },
    },
  });

  if (!sheet) notFound();

  // RBAC: students can only see their own
  if (requestingUserRole === Role.STUDENT && sheet.studentId !== requestingUserId) {
    forbidden();
  }

  // Strip storageKey from pages before returning
  const pages = sheet.pages.map((p) => ({
    id: p.id,
    pageNumber: p.pageNumber,
    createdAt: p.createdAt,
    ocrResult: p.ocrResults[0]
      ? {
          id: p.ocrResults[0].id,
          rawText: p.ocrResults[0].rawText,
          confidence: p.ocrResults[0].confidence,
          ocrEngine: p.ocrResults[0].ocrEngine,
          languageDetected: p.ocrResults[0].languageDetected,
          processingTimeMs: p.ocrResults[0].processingTimeMs,
          createdAt: p.ocrResults[0].createdAt,
        }
      : null,
  }));

  return {
    id: sheet.id,
    uploadStatus: sheet.uploadStatus,
    originalFilename: sheet.originalFilename,
    mimeType: sheet.mimeType,
    pageCount: sheet.pageCount,
    createdAt: sheet.createdAt,
    updatedAt: sheet.updatedAt,
    exam: sheet.exam,
    student: sheet.student,
    pages,
    // Disclaimer: OCR text is AI-generated and unverified
    ocrDisclaimer:
      "OCR text is AI-generated and unverified. It must not be used as official evaluation output without teacher review.",
  };
}
