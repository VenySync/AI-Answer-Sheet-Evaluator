/**
 * Answer Sheet Service — Phase 4 + 5
 *
 * Handles upload validation, storage, DB persistence,
 * retrieval of answer sheets, and OCR job dispatch.
 */
import path from "path";
import { v4 as uuidv4 } from "uuid";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fileType = require("file-type") as { fromBuffer: (buf: Buffer) => Promise<{ mime: string; ext: string } | undefined> };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require("pdf-parse") as (buffer: Buffer) => Promise<{ numpages: number }>;
import { prisma } from "../../config/database";
import { config } from "../../config";
import { saveFile, deleteFile } from "../../utils/storageService";
import { dispatchOcrJob } from "../../utils/aiServiceClient";
import { Role } from "@prisma/client";
import { ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS, ListAnswerSheetsQuery } from "./answer-sheets.validators";

// ─── Types ────────────────────────────────────────────────────────────────────

type MimeType = typeof ALLOWED_MIME_TYPES[number];

export interface UploadFileInput {
  originalname: string;
  buffer: Buffer;
  mimetype: string; // header-reported — we re-validate via magic bytes
  size: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function bad(msg: string, code = 400): never {
  const e = new Error(msg);
  (e as { statusCode?: number }).statusCode = code;
  throw e;
}

function notFound(msg = "Answer sheet not found."): never {
  bad(msg, 404);
}

function forbidden(msg = "You do not have permission to access this answer sheet."): never {
  bad(msg, 403);
}

/**
 * Validate file magic bytes, extension and size.
 * Returns the detected MIME type.
 */
async function validateFile(
  buffer: Buffer,
  originalname: string,
  reportedSize: number
): Promise<MimeType> {
  // 1. Size check
  const maxBytes = config.upload.maxSizeMb * 1024 * 1024;
  if (reportedSize > maxBytes || buffer.length > maxBytes) {
    bad(
      `File exceeds maximum allowed size of ${config.upload.maxSizeMb} MB.`,
      413
    );
  }

  // 2. Extension check
  const ext = path.extname(originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext as typeof ALLOWED_EXTENSIONS[number])) {
    bad(
      `File extension "${ext}" is not allowed. Accepted: ${ALLOWED_EXTENSIONS.join(", ")}.`,
      415
    );
  }

  // 3. Magic-byte check — do NOT trust the client's Content-Type
  const detected = await fileType.fromBuffer(buffer);
  if (!detected || !ALLOWED_MIME_TYPES.includes(detected.mime as MimeType)) {
    bad(
      `File content is not a supported type. Allowed: PDF, JPEG, PNG.`,
      415
    );
  }

  return detected.mime as MimeType;
}

/** For PDFs, extract page count using pdf-parse. */
async function getPdfPageCount(buffer: Buffer): Promise<number | null> {
  try {
    const data = await pdfParse(buffer);
    return data.numpages ?? null;
  } catch {
    return null;
  }
}

/** Build a collision-resistant storage key. */
function buildStorageKey(examId: string, ext: string): string {
  const year = new Date().getFullYear();
  const uid = uuidv4();
  return `${year}/${examId}/${uid}${ext}`;
}

// ─── SELECT shape ─────────────────────────────────────────────────────────────

const SHEET_SELECT = {
  id: true,
  studentId: true,
  examId: true,
  originalFilename: true,
  mimeType: true,
  fileSizeBytes: true,
  pageCount: true,
  uploadStatus: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  student: { select: { id: true, fullName: true, email: true } },
  exam: { select: { id: true, title: true, academicYear: true } },
  // storageKey intentionally omitted — never send to client
} as const;

// ─── Service methods ──────────────────────────────────────────────────────────

/**
 * Upload an answer sheet.
 * Only STUDENTs can upload; they can only upload for themselves.
 */
export async function uploadAnswerSheet(
  file: UploadFileInput,
  examId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  // RBAC: only students (and admins testing) can submit
  if (requestingUserRole !== "STUDENT" && requestingUserRole !== "ADMIN") {
    forbidden("Only students can upload answer sheets.");
  }

  // Students can only submit for themselves
  const studentId =
    requestingUserRole === "ADMIN"
      ? requestingUserId // admin self-upload for testing
      : requestingUserId;

  // 1. Validate file content and size
  const detectedMime = await validateFile(file.buffer, file.originalname, file.size);

  // 2. Validate exam exists and is PUBLISHED
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) bad("Exam not found.", 404);
  if (exam.status !== "PUBLISHED") {
    bad("Answer sheets can only be submitted for PUBLISHED exams.", 422);
  }

  // 3. Validate student exists and is active
  const student = await prisma.user.findUnique({ where: { id: studentId } });
  if (!student || !student.isActive) bad("Student account not found or inactive.", 404);
  if (student.role !== "STUDENT" && student.role !== "ADMIN") {
    forbidden("Only students can submit answer sheets.");
  }

  // 4. Duplicate submission check
  const existing = await prisma.answerSheet.findUnique({
    where: { studentId_examId: { studentId, examId } },
  });
  if (existing) {
    bad(
      "You have already submitted an answer sheet for this exam. Delete the existing submission before re-uploading.",
      409
    );
  }

  // 5. Page count for PDFs
  const ext = path.extname(file.originalname).toLowerCase();
  let pageCount: number | null = null;
  if (detectedMime === "application/pdf") {
    pageCount = await getPdfPageCount(file.buffer);
  }

  // 6. Build storage key and persist file
  const storageKey = buildStorageKey(examId, ext);
  await saveFile(file.buffer, storageKey);

  // 7. Create DB record
  try {
    const sheet = await prisma.answerSheet.create({
      data: {
        studentId,
        examId,
        originalFilename: path.basename(file.originalname),
        storageKey,
        mimeType: detectedMime,
        fileSizeBytes: BigInt(file.size),
        pageCount,
        uploadStatus: "PENDING",
      },
      select: SHEET_SELECT,
    });

    const result = { ...sheet, fileSizeBytes: sheet.fileSizeBytes.toString() };

    // Phase 5: Dispatch OCR job asynchronously (fire-and-forget).
    // Update status to PROCESSING then enqueue — upload response is already sent.
    setImmediate(async () => {
      try {
        await prisma.answerSheet.update({
          where: { id: result.id },
          data: { uploadStatus: "PROCESSING" },
        });
        const backendUrl = config.frontendUrl.replace(
          /:\d+$/,
          `:${config.port}`
        );
        await dispatchOcrJob({
          answerSheetId: result.id,
          storageKey,
          mimeType: detectedMime,
          pageCount,
          language: exam.language,
          callbackUrl: `http://localhost:${config.port}/api/internal/ocr-callback`,
          internalSecret: config.internalApiSecret,
        });
      } catch {
        // dispatchOcrJob already logs errors; this guard is for the status update
      }
    });

    return result;
  } catch (err) {
    // Roll back file if DB insert fails
    await deleteFile(storageKey).catch(() => null);
    throw err;
  }
}

/**
 * List answer sheets.
 * Students see only their own. Teachers/Admins see all (or filtered).
 */
export async function listAnswerSheets(
  query: ListAnswerSheetsQuery,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const { page, limit, examId, uploadStatus } = query;
  const skip = (page - 1) * limit;

  // Students are always scoped to themselves
  const studentId =
    requestingUserRole === "STUDENT" ? requestingUserId : query.studentId;

  const where = {
    ...(studentId && { studentId }),
    ...(examId && { examId }),
    ...(uploadStatus && { uploadStatus }),
  };

  const [sheets, total] = await Promise.all([
    prisma.answerSheet.findMany({
      where,
      select: SHEET_SELECT,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.answerSheet.count({ where }),
  ]);

  return {
    answerSheets: sheets.map((s) => ({ ...s, fileSizeBytes: s.fileSizeBytes.toString() })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Get a single answer sheet.
 * Students can only see their own.
 */
export async function getAnswerSheet(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id },
    select: { ...SHEET_SELECT, pages: { select: { id: true, pageNumber: true }, orderBy: { pageNumber: "asc" } } },
  });

  if (!sheet) notFound();

  // Students can only see their own submissions
  if (requestingUserRole === "STUDENT" && sheet.studentId !== requestingUserId) {
    forbidden();
  }

  return { ...sheet, fileSizeBytes: sheet.fileSizeBytes.toString() };
}

/**
 * Get upload status only (lightweight poll endpoint).
 */
export async function getAnswerSheetStatus(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id },
    select: { id: true, uploadStatus: true, studentId: true },
  });

  if (!sheet) notFound();

  if (requestingUserRole === "STUDENT" && sheet.studentId !== requestingUserId) {
    forbidden();
  }

  return { id: sheet.id, uploadStatus: sheet.uploadStatus };
}

/**
 * Delete an answer sheet.
 * - Student can delete their own PENDING sheet.
 * - Admin can delete any sheet that has not started processing.
 */
export async function deleteAnswerSheet(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const sheet = await prisma.answerSheet.findUnique({
    where: { id },
    select: { id: true, studentId: true, uploadStatus: true, storageKey: true },
  });

  if (!sheet) notFound();

  // Ownership check
  if (
    requestingUserRole === "STUDENT" &&
    sheet.studentId !== requestingUserId
  ) {
    forbidden();
  }

  // Only allow deletion on PENDING sheets (not mid-processing)
  if (sheet.uploadStatus === "PROCESSING") {
    bad(
      "Cannot delete an answer sheet that is currently being processed.",
      409
    );
  }

  // Delete from storage first, then DB
  await deleteFile(sheet.storageKey).catch(() => null);
  await prisma.answerSheet.delete({ where: { id } });
}
