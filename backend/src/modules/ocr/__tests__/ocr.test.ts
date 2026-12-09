/**
 * OCR Results API Tests — Phase 5
 *
 * Tests GET /api/answer-sheets/:id/ocr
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
const BASE_INTERNAL = "/api/internal";
const SECRET = config.internalApiSecret;

function uniqueEmail(prefix = "ocr_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
function uniqueCode() {
  return `OCR${Date.now()}${Math.floor(Math.random() * 1000)}`;
}
async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post(`${BASE_AUTH}/login`).send({ email, password });
  if (!res.body.data?.token) throw new Error(`Login failed for ${email}`);
  return res.body.data.token as string;
}
function minimalPng(): Buffer {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4" +
    "890000000a49444154789c6260000000020001e221bc330000000049454e44ae426082",
    "hex"
  );
}

describe("OCR Results API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  let studentEmail: string;
  let studentToken: string;
  let studentId: string;

  let otherStudentEmail: string;
  let otherStudentToken: string;
  let otherStudentId: string;

  let teacherEmail: string;
  let teacherToken: string;
  let teacherId: string;

  let subjectId: string;
  let examId: string;
  let answerSheetId: string;
  let pageId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Student
    studentEmail = uniqueEmail("ocr_stu");
    const stuRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "OCR Student", email: studentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentId = stuRes.body.data.user.id;
    studentToken = await loginAs(studentEmail, "Test@1234");

    // Other student (should not access first student's OCR)
    otherStudentEmail = uniqueEmail("ocr_other");
    const otherStuRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Other Student", email: otherStudentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    otherStudentId = otherStuRes.body.data.user.id;
    otherStudentToken = await loginAs(otherStudentEmail, "Test@1234");

    // Teacher
    teacherEmail = uniqueEmail("ocr_teacher");
    const teachRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "OCR Teacher", email: teacherEmail, password: "Test@1234", role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacherId = teachRes.body.data.user.id;
    teacherToken = await loginAs(teacherEmail, "Test@1234");

    // Subject + exam
    const subRes = await request(app)
      .post(`${BASE_SUBJECTS}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "OCR Subject", code: uniqueCode(), language: "ENGLISH" });
    subjectId = subRes.body.data.subject.id;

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

    // Upload answer sheet
    const uploadRes = await request(app)
      .post(`${BASE_UPLOAD}/upload`)
      .set("Authorization", `Bearer ${studentToken}`)
      .field("examId", examId)
      .attach("answerSheet", minimalPng(), { filename: "sheet.png", contentType: "image/png" });
    answerSheetId = uploadRes.body.data.answerSheet.id;

    // Create page
    const page = await prisma.answerSheetPage.create({
      data: { answerSheetId, pageNumber: 1, storageKey: `ocr-test/${answerSheetId}/p1.png` },
    });
    pageId = page.id;

    // Send OCR callback to seed an OcrResult
    await request(app)
      .post(`${BASE_INTERNAL}/ocr-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "PROCESSED",
        pages: [{
          pageId,
          rawText: "The quick brown fox jumps over the lazy dog.",
          confidence: 0.95,
          ocrEngine: "PADDLEOCR",
          languageDetected: "en",
          processingTimeMs: 800,
        }],
      });
  });

  afterAll(async () => {
    await prisma.ocrResult.deleteMany({ where: { answerSheetPageId: pageId } });
    await prisma.answerSheetPage.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheet.deleteMany({ where: { examId } });
    await prisma.exam.deleteMany({ where: { id: examId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: { in: [studentId, otherStudentId, teacherId] } } });
  });

  it("returns 401 for unauthenticated request", async () => {
    const res = await request(app).get(`${BASE_UPLOAD}/${answerSheetId}/ocr`);
    expect(res.status).toBe(401);
  });

  it("student can read OCR results for own sheet", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe(answerSheetId);
    expect(res.body.data.pages).toHaveLength(1);
    expect(res.body.data.pages[0].ocrResult).not.toBeNull();
    expect(res.body.data.pages[0].ocrResult.rawText).toBe("The quick brown fox jumps over the lazy dog.");
    expect(res.body.data.pages[0].ocrResult.confidence).toBeCloseTo(0.95);
    expect(res.body.data.pages[0].ocrResult.ocrEngine).toBe("PADDLEOCR");
    expect(res.body.data.pages[0].ocrResult.languageDetected).toBe("en");
  });

  it("includes ocrDisclaimer in response", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(res.body.data.ocrDisclaimer).toMatch(/unverified/i);
    expect(res.body.data.ocrDisclaimer).toMatch(/teacher/i);
  });

  it("student cannot read OCR for another student's sheet", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${otherStudentToken}`);
    expect(res.status).toBe(403);
  });

  it("teacher can read OCR for any sheet", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.student.id).toBe(studentId);
  });

  it("admin can read OCR for any sheet", async () => {
    const adminTok = await loginAs(adminEmail, adminPassword);
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${adminTok}`);
    expect(res.status).toBe(200);
  });

  it("returns 404 for non-existent sheet", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/00000000-0000-0000-0000-000000000000/ocr`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(404);
  });

  it("returns null ocrResult for a page with no OCR yet", async () => {
    // Create a second page with no OCR result
    const page2 = await prisma.answerSheetPage.create({
      data: { answerSheetId, pageNumber: 2, storageKey: `ocr-test/${answerSheetId}/p2.png` },
    });

    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    const p2 = res.body.data.pages.find((p: { pageNumber: number }) => p.pageNumber === 2);
    expect(p2.ocrResult).toBeNull();

    await prisma.answerSheetPage.delete({ where: { id: page2.id } });
  });

  it("does not expose storageKey in any page", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/ocr`)
      .set("Authorization", `Bearer ${teacherToken}`);
    for (const page of res.body.data.pages) {
      expect(page.storageKey).toBeUndefined();
    }
  });
});
