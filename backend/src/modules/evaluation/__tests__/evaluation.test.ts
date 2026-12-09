/**
 * Evaluation API Tests — Phase 6
 *
 * Tests:
 *   GET  /api/answer-sheets/:id/evaluation
 *   POST /api/answer-sheets/:id/evaluation/trigger
 *   POST /api/internal/evaluation-callback
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";
import { config } from "../../../config";

// Mock OCR + evaluation dispatch so uploads don't make real network calls
jest.mock("../../../utils/aiServiceClient", () => ({
  dispatchOcrJob: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../evaluation.service", () => {
  const original = jest.requireActual("../evaluation.service");
  return {
    ...original,
    dispatchEvaluationJob: jest.fn().mockResolvedValue(undefined),
  };
});

const BASE_AUTH     = "/api/auth";
const BASE_ADMIN    = "/api/admin";
const BASE_EXAMS    = "/api/exams";
const BASE_SUBJECTS = "/api/subjects";
const BASE_UPLOAD   = "/api/answer-sheets";
const BASE_INTERNAL = "/api/internal";
const SECRET = config.internalApiSecret;

function uniqueEmail(prefix = "eval_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
function uniqueCode() {
  return `EV${Date.now()}${Math.floor(Math.random() * 1000)}`;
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

describe("Evaluation API", () => {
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
  let questionId: string;
  let criterionId: string;
  let markingSchemeId: string;
  let answerSheetId: string;
  let pageId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Users
    studentEmail = uniqueEmail("ev_stu");
    const stuRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Eval Student", email: studentEmail, password: "Test@1234",
              role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentId = stuRes.body.data.user.id;
    studentToken = await loginAs(studentEmail, "Test@1234");

    otherStudentEmail = uniqueEmail("ev_other");
    const otherStuRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Other Student", email: otherStudentEmail, password: "Test@1234",
              role: "STUDENT", preferredLanguage: "ENGLISH" });
    otherStudentId = otherStuRes.body.data.user.id;
    otherStudentToken = await loginAs(otherStudentEmail, "Test@1234");

    teacherEmail = uniqueEmail("ev_teacher");
    const teachRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Eval Teacher", email: teacherEmail, password: "Test@1234",
              role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacherId = teachRes.body.data.user.id;
    teacherToken = await loginAs(teacherEmail, "Test@1234");

    // Subject + exam
    const subRes = await request(app)
      .post(BASE_SUBJECTS)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Eval Subject", code: uniqueCode(), language: "ENGLISH" });
    subjectId = subRes.body.data.subject.id;

    const examRes = await request(app)
      .post(BASE_EXAMS)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "Eval Exam", subjectId, academicYear: "2026",
              language: "ENGLISH", durationMinutes: 60, maxMarks: 20, passMarks: 8 });
    examId = examRes.body.data.exam.id;

    // Add question
    const qRes = await request(app)
      .post(`${BASE_EXAMS}/${examId}/questions`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "Explain photosynthesis.",
              questionType: "SHORT_ANSWER", marks: 20 });
    questionId = qRes.body.data.question.id;

    // Add marking scheme
    const msRes = await request(app)
      .post(`/api/questions/${questionId}/marking-scheme`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Photosynthesis rubric", totalMarks: 20 });
    if (!msRes.body.data?.scheme?.id) {
      throw new Error(`Failed to create marking scheme: ${JSON.stringify(msRes.body)}`);
    }
    markingSchemeId = msRes.body.data.scheme.id;

    // Add criteria
    const c1Res = await request(app)
      .post(`/api/questions/${questionId}/marking-scheme/criteria`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ criterionText: "Defines photosynthesis correctly", marks: 10, order: 1 });
    criterionId = c1Res.body.data.criterion.id;

    await request(app)
      .post(`/api/questions/${questionId}/marking-scheme/criteria`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ criterionText: "Explains light and dark reactions", marks: 10, order: 2 });

    // Publish exam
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
      data: { answerSheetId, pageNumber: 1, storageKey: `eval-test/${answerSheetId}/p1.png` },
    });
    pageId = page.id;
  });

  afterAll(async () => {
    await prisma.aiScore.deleteMany({ where: { answerSheetId } });
    await prisma.ocrResult.deleteMany({ where: { answerSheetPageId: pageId } });
    await prisma.answerSheetPage.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheet.deleteMany({ where: { examId } });
    await prisma.exam.deleteMany({ where: { id: examId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({
      where: { id: { in: [studentId, otherStudentId, teacherId] } },
    });
  });

  // ─── GET evaluation (no scores yet) ────────────────────────────────────────

  it("returns 401 without auth", async () => {
    const res = await request(app).get(`${BASE_UPLOAD}/${answerSheetId}/evaluation`);
    expect(res.status).toBe(401);
  });

  it("student can read own evaluation (no scores yet)", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/evaluation`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.evaluationStatus).toBe("NOT_STARTED");
    expect(res.body.data.questions).toEqual([]);
    expect(res.body.data.overallAwardedMarks).toBe(0);
    expect(res.body.data.evaluationDisclaimer).toMatch(/provisional/i);
  });

  it("other student cannot read this evaluation", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/evaluation`)
      .set("Authorization", `Bearer ${otherStudentToken}`);
    expect(res.status).toBe(403);
  });

  it("teacher can read any evaluation", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/evaluation`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
  });

  it("returns 404 for non-existent sheet", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/00000000-0000-0000-0000-000000000000/evaluation`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(404);
  });

  // ─── Evaluation callback ───────────────────────────────────────────────────

  it("rejects callback without secret", async () => {
    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .send({ answerSheetId, status: "COMPLETED", scores: [] });
    expect(res.status).toBe(401);
  });

  it("rejects callback with wrong secret", async () => {
    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .set("x-internal-secret", "wrong")
      .send({ answerSheetId, status: "COMPLETED", scores: [] });
    expect(res.status).toBe(401);
  });

  it("rejects callback with invalid body", async () => {
    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId, status: "IN_PROGRESS" });
    expect(res.status).toBe(400);
  });

  it("marks sheet as FAILED on failed evaluation", async () => {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "PROCESSING" },
    });

    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .set("x-internal-secret", SECRET)
      .send({ answerSheetId, status: "FAILED", errorMessage: "LaBSE OOM" });

    expect(res.status).toBe(200);
    const sheet = await prisma.answerSheet.findUnique({ where: { id: answerSheetId } });
    expect(sheet?.evaluationStatus).toBe("FAILED");
  });

  it("saves AiScore rows and marks COMPLETED on successful evaluation", async () => {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "PROCESSING" },
    });
    await prisma.aiScore.deleteMany({ where: { answerSheetId } });

    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "COMPLETED",
        scores: [
          {
            questionId,
            criterionId,
            studentText: "Photosynthesis is the process by which plants make food.",
            referenceText: "Defines photosynthesis correctly",
            similarityScore: 0.82,
            awardedMarks: 8.2,
            maxMarks: 10,
            rationale: "Student text closely matches the criterion definition.",
            modelUsed: "LaBSE",
            processingTimeMs: 450,
          },
        ],
      });

    expect(res.status).toBe(200);

    const sheet = await prisma.answerSheet.findUnique({ where: { id: answerSheetId } });
    expect(sheet?.evaluationStatus).toBe("COMPLETED");

    const scores = await prisma.aiScore.findMany({ where: { answerSheetId } });
    expect(scores.length).toBe(1);
    expect(scores[0].similarityScore).toBeCloseTo(0.82);
    expect(Number(scores[0].awardedMarks)).toBeCloseTo(8.2);
    expect(scores[0].modelUsed).toBe("LaBSE");
  });

  it("is idempotent: re-evaluation replaces previous scores", async () => {
    await prisma.answerSheet.update({
      where: { id: answerSheetId },
      data: { evaluationStatus: "PROCESSING" },
    });

    const res = await request(app)
      .post(`${BASE_INTERNAL}/evaluation-callback`)
      .set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "COMPLETED",
        scores: [
          {
            questionId,
            studentText: "Updated answer text.",
            referenceText: "Defines photosynthesis correctly",
            similarityScore: 0.65,
            awardedMarks: 6.5,
            maxMarks: 10,
            modelUsed: "LaBSE",
            processingTimeMs: 300,
          },
        ],
      });

    expect(res.status).toBe(200);
    const scores = await prisma.aiScore.findMany({ where: { answerSheetId } });
    expect(scores.length).toBe(1);
    expect(Number(scores[0].awardedMarks)).toBeCloseTo(6.5);
  });

  // ─── GET evaluation with scores ────────────────────────────────────────────

  it("returns evaluation with scores, grouped by question", async () => {
    const res = await request(app)
      .get(`${BASE_UPLOAD}/${answerSheetId}/evaluation`)
      .set("Authorization", `Bearer ${teacherToken}`);

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.evaluationStatus).toBe("COMPLETED");
    expect(data.questions).toHaveLength(1);
    expect(data.questions[0].questionNumber).toBe(1);
    expect(data.questions[0].criteria).toHaveLength(1);
    expect(data.questions[0].criteria[0].similarityScore).toBeCloseTo(0.65);
    expect(data.overallAwardedMarks).toBeCloseTo(6.5);
  });

  // ─── Trigger endpoint ──────────────────────────────────────────────────────

  it("teacher can trigger re-evaluation", async () => {
    const res = await request(app)
      .post(`${BASE_UPLOAD}/${answerSheetId}/evaluation/trigger`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(202);
    expect(res.body.message).toMatch(/queued/i);
  });

  it("student cannot trigger evaluation", async () => {
    const res = await request(app)
      .post(`${BASE_UPLOAD}/${answerSheetId}/evaluation/trigger`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });
});
