/**
 * Internal API Tests — Phase 5
 *
 * Tests the OCR callback endpoint:
 *   POST /api/internal/ocr-callback
 *
 * Uses real DB. Mocks the AI service HTTP call in answer-sheets.service.ts
 * via jest.mock so upload tests stay fast.
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";
import { config } from "../../../config";

// Mock OCR dispatch so uploads don't make real network calls
jest.mock("../../../utils/aiServiceClient", () => ({
  dispatchOcrJob: jest.fn().mockResolvedValue(undefined),
}));

const BASE_AUTH = "/api/auth";
const BASE_ADMIN = "/api/admin";
const BASE_EXAMS = "/api/exams";
const BASE_SUBJECTS = "/api/subjects";
const BASE_UPLOAD = "/api/answer-sheets";
const BASE = "/api/internal";

const SECRET = config.internalApiSecret;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function uniqueEmail(prefix = "int_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
function uniqueCode() {
  return `INT${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post(`${BASE_AUTH}/login`).send({ email, password });
  if (!res.body.data?.token) throw new Error(`Login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.data.token as string;
}

function minimalPng(): Buffer {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4" +
    "890000000a49444154789c6260000000020001e221bc330000000049454e44ae426082",
    "hex"
  );
}

// ─── Test suite ───────────────────────────────────────────────────────────────

describe("Internal OCR Callback API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  let studentEmail: string;
  let studentToken: string;
  let studentId: string;

  let subjectId: string;
  let examId: string;
  let answerSheetId: string;
  let pageId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Create student
    studentEmail = uniqueEmail("int_student");
    const stuRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "OCR Student", email: studentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentId = stuRes.body.data.user.id;
    studentToken = await loginAs(studentEmail, "Test@1234");

    // Create subject
    const subRes = await request(app)
      .post(`${BASE_SUBJECTS}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "OCR Subject", code: uniqueCode(), language: "ENGLISH" });
    subjectId = subRes.body.data.subject.id;

    // Create published exam
    const examRes = await request(app)
      .post(`${BASE_EXAMS}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "OCR Exam",
        subjectId,
        academicYear: "2026",
        language: "ENGLISH",
        durationMinutes: 120,
        maxMarks: 100,
        passMarks: 40,
      });
    examId = examRes.body.data.exam.id;
    // Add a question (required to publish)
    await request(app)
      .post(`${BASE_EXAMS}/${examId}/questions`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "Test question", questionType: "SHORT_ANSWER", marks: 10 });
    // Publish the exam so students can submit
    await request(app)
      .patch(`${BASE_EXAMS}/${examId}/publish`)
      .set("Authorization", `Bearer ${adminToken}`);

    // Upload an answer sheet (PNG) so we have a real sheet + page row
    const uploadRes = await request(app)
      .post(`${BASE_UPLOAD}/upload`)
      .set("Authorization", `Bearer ${studentToken}`)
      .field("examId", examId)
      .attach("answerSheet", minimalPng(), { filename: "sheet.png", contentType: "image/png" });

    expect(uploadRes.status).toBe(201);
    answerSheetId = uploadRes.body.data.answerSheet.id;

    // Create an AnswerSheetPage manually (normally the AI service would do this)
    const page = await prisma.answerSheetPage.create({
      data: {
        answerSheetId,
        pageNumber: 1,
        storageKey: `test-pages/${answerSheetId}/page-1.png`,
      },
    });
    pageId = page.id;
  });

  afterAll(async () => {
    // Cleanup in FK order
    await prisma.ocrResult.deleteMany({ where: { answerSheetPageId: pageId } });
    await prisma.answerSheetPage.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheet.deleteMany({ where: { examId } });
    await prisma.exam.deleteMany({ where: { id: examId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: studentId } });
  });

  // ─── Authentication ─────────────────────────────────────────────────────

  it("rejects request with no secret", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .send({ answerSheetId, status: "PROCESSED", pages: [] });
    expect(res.status).toBe(401);
  });

  it("rejects request with wrong secret", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", "wrong-secret")
      .send({ answerSheetId, status: "PROCESSED", pages: [] });
    expect(res.status).toBe(401);
  });

  // ─── Validation ─────────────────────────────────────────────────────────

  it("rejects missing answerSheetId", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({ status: "PROCESSED", pages: [] });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("rejects invalid status value", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId, status: "RUNNING", pages: [] });
    expect(res.status).toBe(400);
  });

  it("rejects non-UUID answerSheetId", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId: "not-a-uuid", status: "PROCESSED", pages: [] });
    expect(res.status).toBe(400);
  });

  // ─── FAILED status ──────────────────────────────────────────────────────

  it("marks answer sheet as FAILED when status=FAILED", async () => {
    // First reset to PROCESSING
    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSING" } });

    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId, status: "FAILED", errorMessage: "OCR engine crashed" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const sheet = await prisma.answerSheet.findUnique({ where: { id: answerSheetId } });
    expect(sheet?.uploadStatus).toBe("FAILED");
  });

  // ─── PROCESSED status ───────────────────────────────────────────────────

  it("saves OcrResult and marks PROCESSED when status=PROCESSED with valid page", async () => {
    // Reset status
    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSING" } });
    await prisma.ocrResult.deleteMany({ where: { answerSheetPageId: pageId } });

    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "PROCESSED",
        pages: [
          {
            pageId,
            rawText: "This is the extracted text from the answer sheet.",
            confidence: 0.87,
            ocrEngine: "PADDLEOCR",
            languageDetected: "en",
            processingTimeMs: 1234,
            metadata: { wordCount: 10 },
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Verify DB
    const sheet = await prisma.answerSheet.findUnique({ where: { id: answerSheetId } });
    expect(sheet?.uploadStatus).toBe("PROCESSED");

    const ocrResult = await prisma.ocrResult.findFirst({ where: { answerSheetPageId: pageId } });
    expect(ocrResult).not.toBeNull();
    expect(ocrResult?.rawText).toBe("This is the extracted text from the answer sheet.");
    expect(ocrResult?.confidence).toBeCloseTo(0.87);
    expect(ocrResult?.ocrEngine).toBe("PADDLEOCR");
    expect(ocrResult?.languageDetected).toBe("en");
    expect(ocrResult?.processingTimeMs).toBe(1234);
  });

  it("is idempotent: re-processing replaces the previous OcrResult", async () => {
    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSING" } });

    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "PROCESSED",
        pages: [
          {
            pageId,
            rawText: "Updated OCR text after re-run.",
            confidence: 0.92,
            ocrEngine: "TESSERACT",
            languageDetected: "ta",
            processingTimeMs: 500,
          },
        ],
      });

    expect(res.status).toBe(200);

    const results = await prisma.ocrResult.findMany({ where: { answerSheetPageId: pageId } });
    expect(results.length).toBe(1); // only one per page
    expect(results[0].rawText).toBe("Updated OCR text after re-run.");
    expect(results[0].ocrEngine).toBe("TESSERACT");
  });

  it("skips unknown pageId silently and still marks PROCESSED", async () => {
    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSING" } });

    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "PROCESSED",
        pages: [
          {
            pageId: "00000000-0000-0000-0000-000000000000",
            rawText: "Ghost page",
            confidence: 0.5,
            ocrEngine: "PADDLEOCR",
            processingTimeMs: 100,
          },
        ],
      });

    expect(res.status).toBe(200);
    const sheet = await prisma.answerSheet.findUnique({ where: { id: answerSheetId } });
    expect(sheet?.uploadStatus).toBe("PROCESSED");
  });

  it("returns 404 for a non-existent answer sheet", async () => {
    const res = await request(app)
      .post(`${BASE}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId: "00000000-0000-0000-0000-000000000000", status: "FAILED" });
    expect(res.status).toBe(404);
  });
});
