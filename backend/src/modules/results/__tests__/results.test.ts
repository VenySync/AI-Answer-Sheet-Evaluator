/**
 * Results API Tests — Phase 8
 *
 * Tests the full publication workflow:
 *   GET  /api/results/pending-publication
 *   GET  /api/results
 *   GET  /api/results/:id
 *   POST /api/results/:reviewId/publish
 *   POST /api/results/:id/withdraw
 *   POST /api/results/:id/feedback
 *   GET  /api/student/results
 *   GET  /api/student/results/:id
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";
import { config } from "../../../config";

jest.mock("../../../utils/aiServiceClient", () => ({
  dispatchOcrJob: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../../modules/evaluation/evaluation.service", () => {
  const original = jest.requireActual("../../../modules/evaluation/evaluation.service");
  return { ...original, dispatchEvaluationJob: jest.fn().mockResolvedValue(undefined) };
});

const BASE_AUTH     = "/api/auth";
const BASE_ADMIN    = "/api/admin";
const BASE_EXAMS    = "/api/exams";
const BASE_SUBJECTS = "/api/subjects";
const BASE_UPLOAD   = "/api/answer-sheets";
const BASE_INTERNAL = "/api/internal";
const BASE_REVIEWS  = "/api/reviews";
const BASE          = "/api/results";
const BASE_STUDENT  = "/api/student/results";
const SECRET = config.internalApiSecret;

function uniqueEmail(prefix = "rs") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
function uniqueCode() {
  return `RS${Date.now()}${Math.floor(Math.random() * 1000)}`;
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

describe("Results Publication API", () => {
  const adminEmail    = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  let teacherEmail: string; let teacherToken: string; let teacherId: string;
  let studentEmail: string; let studentToken: string; let studentId: string;
  let student2Email: string; let student2Token: string; let student2Id: string;

  let subjectId: string;
  let examId: string;
  let questionId: string;
  let criterionId: string;
  let answerSheetId: string;
  let reviewId: string;
  let resultId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Create teacher
    teacherEmail = uniqueEmail("rs_teach");
    const tRes = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Results Teacher", email: teacherEmail, password: "Test@1234", role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacherId = tRes.body.data.user.id;
    teacherToken = await loginAs(teacherEmail, "Test@1234");

    // Create student
    studentEmail = uniqueEmail("rs_stu");
    const sRes = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Results Student", email: studentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentId = sRes.body.data.user.id;
    studentToken = await loginAs(studentEmail, "Test@1234");

    // Create second student (for isolation tests)
    student2Email = uniqueEmail("rs_stu2");
    const s2Res = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Results Student 2", email: student2Email, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    student2Id = s2Res.body.data.user.id;
    student2Token = await loginAs(student2Email, "Test@1234");

    // Subject + exam + question + marking scheme
    const subRes = await request(app).post(BASE_SUBJECTS).set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "RS Subject", code: uniqueCode(), language: "ENGLISH" });
    subjectId = subRes.body.data.subject.id;

    const examRes = await request(app).post(BASE_EXAMS).set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "RS Exam", subjectId, academicYear: "2026", language: "ENGLISH", durationMinutes: 60, maxMarks: 20, passMarks: 8 });
    examId = examRes.body.data.exam.id;

    const qRes = await request(app).post(`${BASE_EXAMS}/${examId}/questions`).set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "Explain osmosis.", questionType: "SHORT_ANSWER", marks: 20 });
    questionId = qRes.body.data.question.id;

    const msRes = await request(app).post(`/api/questions/${questionId}/marking-scheme`).set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "Osmosis rubric", totalMarks: 20 });
    const c1 = await request(app).post(`/api/questions/${questionId}/marking-scheme/criteria`).set("Authorization", `Bearer ${adminToken}`)
      .send({ criterionText: "Defines osmosis", marks: 20, order: 1 });
    criterionId = c1.body.data.criterion.id;

    await request(app).patch(`${BASE_EXAMS}/${examId}/publish`).set("Authorization", `Bearer ${adminToken}`);

    // Upload + simulate completed pipeline
    const uploadRes = await request(app).post(`${BASE_UPLOAD}/upload`).set("Authorization", `Bearer ${studentToken}`)
      .field("examId", examId)
      .attach("answerSheet", minimalPng(), { filename: "sheet.png", contentType: "image/png" });
    answerSheetId = uploadRes.body.data.answerSheet.id;

    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSED" } });

    // Seed AI scores
    await request(app).post(`${BASE_INTERNAL}/evaluation-callback`).set("x-internal-secret", SECRET)
      .send({
        answerSheetId, status: "COMPLETED",
        scores: [{ questionId, criterionId, studentText: "Osmosis is water movement.", referenceText: "Defines osmosis", similarityScore: 0.88, awardedMarks: 17.6, maxMarks: 20, rationale: "Good", modelUsed: "LaBSE", processingTimeMs: 300 }],
      });

    // Create + approve review
    const revRes = await request(app).post(BASE_REVIEWS).set("Authorization", `Bearer ${teacherToken}`)
      .send({ answerSheetId });
    reviewId = revRes.body.data.id;

    await request(app).patch(`${BASE_REVIEWS}/${reviewId}/approve`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ teacherComment: "Approved." });
  });

  afterAll(async () => {
    await prisma.publishedQuestionMark.deleteMany({ where: { result: { examId } } });
    await prisma.publishedResult.deleteMany({ where: { examId } });
    await prisma.teacherReviewAction.deleteMany({ where: { review: { answerSheetId } } });
    await prisma.reviewedCriterionMark.deleteMany({ where: { review: { answerSheetId } } });
    await prisma.teacherReview.deleteMany({ where: { answerSheetId } });
    await prisma.aiScore.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheetPage.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheet.deleteMany({ where: { examId } });
    await prisma.exam.deleteMany({ where: { id: examId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: { in: [teacherId, studentId, student2Id] } } });
  });

  // ─── Pending publication ──────────────────────────────────────────────────

  it("teacher can list pending publication reviews", async () => {
    const res = await request(app).get(`${BASE}/pending-publication`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBeGreaterThanOrEqual(1);
    const found = res.body.data.pending.find((p: { reviewId: string }) => p.reviewId === reviewId);
    expect(found).toBeDefined();
    expect(found.totalApprovedMarks).toBeCloseTo(17.6, 1);
  });

  it("student cannot access pending publication", async () => {
    const res = await request(app).get(`${BASE}/pending-publication`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  it("unauthenticated request is rejected", async () => {
    const res = await request(app).get(`${BASE}/pending-publication`);
    expect(res.status).toBe(401);
  });

  // ─── Publish result ───────────────────────────────────────────────────────

  it("student cannot publish a result", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/publish`).set("Authorization", `Bearer ${studentToken}`)
      .send({});
    expect(res.status).toBe(403);
  });

  it("teacher can publish an APPROVED review", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/publish`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ studentFeedback: "Well done! Good understanding of osmosis.", grade: "B+" });

    expect(res.status).toBe(201);
    const data = res.body.data;
    expect(data.status).toBe("PUBLISHED");
    expect(data.percentage).toBeGreaterThan(0);
    expect(data.grade).toBe("B+");
    expect(data.studentFeedback).toBe("Well done! Good understanding of osmosis.");
    expect(data.questionMarks).toHaveLength(1);
    expect(data.questionMarks[0].approvedMarks).toBeCloseTo(17.6, 1);
    resultId = data.id;
  });

  it("prevents duplicate publication", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/publish`).set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already published/i);
  });

  it("cannot publish a non-APPROVED review", async () => {
    // Create a separate rejected review to test this
    const stu3Email = uniqueEmail("rs_stu3");
    await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Stu3", email: stu3Email, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    const stu3Tok = await loginAs(stu3Email, "Test@1234");

    const ex3Res = await request(app).post(BASE_EXAMS).set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "RS Exam3", subjectId, academicYear: "2026", language: "ENGLISH", durationMinutes: 30, maxMarks: 10, passMarks: 4 });
    const ex3Id = ex3Res.body.data.exam.id;
    await request(app).post(`${BASE_EXAMS}/${ex3Id}/questions`).set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "Q", questionType: "SHORT_ANSWER", marks: 10 });
    await request(app).patch(`${BASE_EXAMS}/${ex3Id}/publish`).set("Authorization", `Bearer ${adminToken}`);

    const up3 = await request(app).post(`${BASE_UPLOAD}/upload`).set("Authorization", `Bearer ${stu3Tok}`)
      .field("examId", ex3Id)
      .attach("answerSheet", minimalPng(), { filename: "s3.png", contentType: "image/png" });
    const sheet3Id = up3.body.data.answerSheet.id;
    await prisma.answerSheet.update({ where: { id: sheet3Id }, data: { uploadStatus: "PROCESSED" } });

    const q3Id = (await prisma.question.findFirst({ where: { examId: ex3Id } }))!.id;
    await request(app).post(`${BASE_INTERNAL}/evaluation-callback`).set("x-internal-secret", SECRET)
      .send({ answerSheetId: sheet3Id, status: "COMPLETED", scores: [{ questionId: q3Id, studentText: "x", referenceText: "y", similarityScore: 0.3, awardedMarks: 3, maxMarks: 10, modelUsed: "LaBSE", processingTimeMs: 100 }] });

    const rev3Res = await request(app).post(BASE_REVIEWS).set("Authorization", `Bearer ${teacherToken}`)
      .send({ answerSheetId: sheet3Id });
    const rev3Id = rev3Res.body.data.id;

    // Reject it
    await request(app).patch(`${BASE_REVIEWS}/${rev3Id}/reject`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ rejectionReason: "Not legible." });

    const res = await request(app).post(`${BASE}/${rev3Id}/publish`).set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/APPROVED/i);

    // Cleanup
    await prisma.teacherReviewAction.deleteMany({ where: { review: { answerSheetId: sheet3Id } } });
    await prisma.reviewedCriterionMark.deleteMany({ where: { review: { answerSheetId: sheet3Id } } });
    await prisma.teacherReview.deleteMany({ where: { answerSheetId: sheet3Id } });
    await prisma.aiScore.deleteMany({ where: { answerSheetId: sheet3Id } });
    await prisma.answerSheet.deleteMany({ where: { id: sheet3Id } });
    await prisma.exam.deleteMany({ where: { id: ex3Id } });
    const stu3 = await prisma.user.findFirst({ where: { email: stu3Email } });
    if (stu3) await prisma.user.delete({ where: { id: stu3.id } });
  });

  // ─── Student result access ────────────────────────────────────────────────

  it("student can list their own published results", async () => {
    const res = await request(app).get(BASE_STUDENT).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.total).toBeGreaterThanOrEqual(1);
    const found = data.results.find((r: { id: string }) => r.id === resultId);
    expect(found).toBeDefined();
    expect(found.status).toBe("PUBLISHED");
    expect(found.percentage).toBeGreaterThan(0);
  });

  it("student can get their own result detail", async () => {
    const res = await request(app).get(`${BASE_STUDENT}/${resultId}`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.id).toBe(resultId);
    expect(data.studentFeedback).toBe("Well done! Good understanding of osmosis.");
    expect(data.questionMarks).toHaveLength(1);
    // Students must NOT see internal fields
    expect(data.student).toBeUndefined();
    expect(data.publishedBy).toBeUndefined();
    expect(data.reviewId).toBeUndefined();
    expect(data.withdrawnBy).toBeUndefined();
  });

  it("second student cannot access first student's result", async () => {
    const res = await request(app).get(`${BASE_STUDENT}/${resultId}`).set("Authorization", `Bearer ${student2Token}`);
    expect(res.status).toBe(403);
  });

  it("unauthenticated student request is rejected", async () => {
    const res = await request(app).get(BASE_STUDENT);
    expect(res.status).toBe(401);
  });

  it("teacher role cannot use student results endpoint", async () => {
    const res = await request(app).get(BASE_STUDENT).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(403);
  });

  // ─── Teacher/admin result view ────────────────────────────────────────────

  it("teacher can list all published results", async () => {
    const res = await request(app).get(BASE).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.results)).toBe(true);
    const found = res.body.data.results.find((r: { id: string }) => r.id === resultId);
    expect(found).toBeDefined();
  });

  it("teacher can get result detail with student info", async () => {
    const res = await request(app).get(`${BASE}/${resultId}`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.student).toBeDefined();
    expect(data.student.fullName).toBe("Results Student");
    expect(data.publishedBy).toBeDefined();
  });

  it("student cannot access teacher results endpoint", async () => {
    const res = await request(app).get(BASE).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  // ─── Feedback update ──────────────────────────────────────────────────────

  it("teacher can update student feedback", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/feedback`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ studentFeedback: "Excellent work! Outstanding understanding of osmosis." });
    expect(res.status).toBe(200);

    // Verify student sees updated feedback
    const studentRes = await request(app).get(`${BASE_STUDENT}/${resultId}`).set("Authorization", `Bearer ${studentToken}`);
    expect(studentRes.body.data.studentFeedback).toBe("Excellent work! Outstanding understanding of osmosis.");
  });

  it("student cannot update feedback", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/feedback`).set("Authorization", `Bearer ${studentToken}`)
      .send({ studentFeedback: "I want to change my feedback!" });
    expect(res.status).toBe(403);
  });

  // ─── Withdrawal ───────────────────────────────────────────────────────────

  it("teacher can withdraw a published result", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/withdraw`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ withdrawReason: "Marks under re-review." });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("WITHDRAWN");
    expect(res.body.data.withdrawReason).toBe("Marks under re-review.");
  });

  it("student cannot see withdrawn result", async () => {
    const res = await request(app).get(`${BASE_STUDENT}/${resultId}`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(404);
  });

  it("withdrawn result disappears from student list", async () => {
    const res = await request(app).get(BASE_STUDENT).set("Authorization", `Bearer ${studentToken}`);
    const found = res.body.data.results.find((r: { id: string }) => r.id === resultId);
    expect(found).toBeUndefined();
  });

  it("prevents duplicate withdrawal", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/withdraw`).set("Authorization", `Bearer ${teacherToken}`)
      .send({ withdrawReason: "Again?" });
    expect(res.status).toBe(409);
  });

  it("requires withdrawal reason", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/withdraw`).set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it("student cannot withdraw a result", async () => {
    const res = await request(app).post(`${BASE}/${resultId}/withdraw`).set("Authorization", `Bearer ${studentToken}`)
      .send({ withdrawReason: "I want it withdrawn." });
    expect(res.status).toBe(403);
  });

  // ─── Grade and percentage ─────────────────────────────────────────────────

  it("percentage is calculated correctly (approvedMarks / maxMarks × 100)", async () => {
    const res = await request(app).get(`${BASE}/${resultId}`).set("Authorization", `Bearer ${teacherToken}`);
    const data = res.body.data;
    const expected = Math.round((data.approvedMarks / data.maxMarks) * 10000) / 100;
    expect(data.percentage).toBeCloseTo(expected, 1);
  });

  it("404 for non-existent result", async () => {
    const res = await request(app).get(`${BASE}/00000000-0000-0000-0000-000000000000`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(404);
  });
});
