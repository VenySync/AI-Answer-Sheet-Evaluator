/**
 * Teacher Review API Tests — Phase 7
 *
 * Tests the full review workflow:
 *   POST   /api/reviews                      — create review
 *   GET    /api/reviews                      — list reviews
 *   GET    /api/reviews/:id                  — detail
 *   PATCH  /api/reviews/:id/approve          — approve
 *   PATCH  /api/reviews/:id/reject           — reject
 *   PATCH  /api/reviews/:id/request-revision — request revision
 *   PATCH  /api/reviews/:id/marks/:markId    — edit criterion mark
 *   POST   /api/reviews/:id/comment          — add comment
 *   POST   /api/reviews/:id/reopen           — reopen (admin)
 *   GET    /api/answer-sheets/:id/review     — get review by sheet
 *
 * Uses real DB. OCR dispatch and evaluation dispatch are mocked.
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";
import { config } from "../../../config";

// Mock AI dispatch so uploads/evaluations don't make real network calls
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
const BASE          = "/api/reviews";
const SECRET = config.internalApiSecret;

function uniqueEmail(prefix = "rv") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
function uniqueCode() {
  return `RV${Date.now()}${Math.floor(Math.random() * 1000)}`;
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

describe("Teacher Review API", () => {
  const adminEmail    = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  let teacherEmail: string; let teacherToken: string; let teacherId: string;
  let teacher2Email: string; let teacher2Token: string; let teacher2Id: string;
  let studentEmail: string; let studentToken: string; let studentId: string;

  let subjectId: string;
  let examId: string;
  let questionId: string;
  let markingSchemeId: string;
  let criterionId: string;
  let criterion2Id: string;
  let answerSheetId: string;
  let pageId: string;
  let reviewId: string;
  let markId: string;    // ReviewedCriterionMark id

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Teacher
    teacherEmail = uniqueEmail("rv_teach");
    const tRes = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Review Teacher", email: teacherEmail, password: "Test@1234", role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacherId = tRes.body.data.user.id;
    teacherToken = await loginAs(teacherEmail, "Test@1234");

    // Second teacher (should not see private data, but can access reviews in this phase)
    teacher2Email = uniqueEmail("rv_teach2");
    const t2Res = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Review Teacher 2", email: teacher2Email, password: "Test@1234", role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacher2Id = t2Res.body.data.user.id;
    teacher2Token = await loginAs(teacher2Email, "Test@1234");

    // Student
    studentEmail = uniqueEmail("rv_stu");
    const sRes = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Review Student", email: studentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentId = sRes.body.data.user.id;
    studentToken = await loginAs(studentEmail, "Test@1234");

    // Subject
    const subRes = await request(app).post(`${BASE_SUBJECTS}`).set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Review Subject", code: uniqueCode(), language: "ENGLISH" });
    subjectId = subRes.body.data.subject.id;

    // Exam
    const examRes = await request(app).post(BASE_EXAMS).set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "Review Exam", subjectId, academicYear: "2026", language: "ENGLISH", durationMinutes: 60, maxMarks: 20, passMarks: 8 });
    examId = examRes.body.data.exam.id;

    // Question
    const qRes = await request(app).post(`${BASE_EXAMS}/${examId}/questions`).set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "What is photosynthesis?", questionType: "SHORT_ANSWER", marks: 20 });
    questionId = qRes.body.data.question.id;

    // Marking scheme
    const msRes = await request(app).post(`/api/questions/${questionId}/marking-scheme`).set("Authorization", `Bearer ${adminToken}`)
      .send({ description: "PS rubric", totalMarks: 20 });
    markingSchemeId = msRes.body.data.scheme.id;

    // Criteria
    const c1 = await request(app).post(`/api/questions/${questionId}/marking-scheme/criteria`).set("Authorization", `Bearer ${adminToken}`)
      .send({ criterionText: "Defines photosynthesis", marks: 10, order: 1 });
    criterionId = c1.body.data.criterion.id;

    const c2 = await request(app).post(`/api/questions/${questionId}/marking-scheme/criteria`).set("Authorization", `Bearer ${adminToken}`)
      .send({ criterionText: "Explains light reactions", marks: 10, order: 2 });
    criterion2Id = c2.body.data.criterion.id;

    // Publish exam
    await request(app).patch(`${BASE_EXAMS}/${examId}/publish`).set("Authorization", `Bearer ${adminToken}`);

    // Upload answer sheet
    const uploadRes = await request(app).post(`${BASE_UPLOAD}/upload`).set("Authorization", `Bearer ${studentToken}`)
      .field("examId", examId)
      .attach("answerSheet", minimalPng(), { filename: "sheet.png", contentType: "image/png" });
    answerSheetId = uploadRes.body.data.answerSheet.id;

    // Create page
    const page = await prisma.answerSheetPage.create({
      data: { answerSheetId, pageNumber: 1, storageKey: `rv-test/${answerSheetId}/p1.png` },
    });
    pageId = page.id;

    // Seed OCR result + evaluation scores (simulate completed pipeline)
    await prisma.answerSheet.update({ where: { id: answerSheetId }, data: { uploadStatus: "PROCESSED" } });

    // Send evaluation callback to seed AiScore rows
    await request(app).post(`${BASE_INTERNAL}/evaluation-callback`).set("x-internal-secret", SECRET)
      .send({
        answerSheetId,
        status: "COMPLETED",
        scores: [
          { questionId, criterionId, studentText: "Photosynthesis converts light to food.", referenceText: "Defines photosynthesis", similarityScore: 0.85, awardedMarks: 8.5, maxMarks: 10, rationale: "Strong match", modelUsed: "LaBSE", processingTimeMs: 300 },
          { questionId, criterionId: criterion2Id, studentText: "Light reactions produce ATP.", referenceText: "Explains light reactions", similarityScore: 0.70, awardedMarks: 7.0, maxMarks: 10, rationale: "Partial match", modelUsed: "LaBSE", processingTimeMs: 280 },
        ],
      });
  });

  afterAll(async () => {
    await prisma.teacherReviewAction.deleteMany({ where: { review: { answerSheetId } } });
    await prisma.reviewedCriterionMark.deleteMany({ where: { review: { answerSheetId } } });
    await prisma.teacherReview.deleteMany({ where: { answerSheetId } });
    await prisma.aiScore.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheetPage.deleteMany({ where: { answerSheetId } });
    await prisma.answerSheet.deleteMany({ where: { examId } });
    await prisma.exam.deleteMany({ where: { id: examId } });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.user.deleteMany({ where: { id: { in: [teacherId, teacher2Id, studentId] } } });
  });

  // ─── Authentication & Authorization ────────────────────────────────────────

  it("rejects unauthenticated request to list reviews", async () => {
    const res = await request(app).get(BASE);
    expect(res.status).toBe(401);
  });

  it("student cannot list reviews", async () => {
    const res = await request(app).get(BASE).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  it("student cannot create a review", async () => {
    const res = await request(app).post(BASE).set("Authorization", `Bearer ${studentToken}`)
      .send({ answerSheetId });
    expect(res.status).toBe(403);
  });

  // ─── Create review ─────────────────────────────────────────────────────────

  it("teacher can create a review from completed evaluation", async () => {
    const res = await request(app).post(BASE).set("Authorization", `Bearer ${teacherToken}`)
      .send({ answerSheetId });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const data = res.body.data;
    expect(data.status).toBe("PENDING_REVIEW");
    expect(data.totalAiMarks).toBeCloseTo(15.5, 1);
    expect(data.questions).toHaveLength(1);
    expect(data.questions[0].criteria).toHaveLength(2);
    expect(data.reviewDisclaimer).toMatch(/provisional/i);

    reviewId = data.id;
    markId = data.questions[0].criteria[0].id;
  });

  it("creating a review is idempotent (returns existing review)", async () => {
    const res = await request(app).post(BASE).set("Authorization", `Bearer ${teacherToken}`)
      .send({ answerSheetId });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe(reviewId);
  });

  it("cannot create a review when evaluation is not COMPLETED", async () => {
    // Create a separate answer sheet in PROCESSING state to test this
    const stu2Email = uniqueEmail("rv_stu2");
    await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Stu2", email: stu2Email, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    const stu2Tok = await loginAs(stu2Email, "Test@1234");

    // We need a second exam to allow another upload
    const ex2 = await request(app).post(BASE_EXAMS).set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "RV Exam2", subjectId, academicYear: "2026", language: "ENGLISH", durationMinutes: 30, maxMarks: 10, passMarks: 4 });
    const ex2Id = ex2.body.data.exam.id;
    await request(app).post(`${BASE_EXAMS}/${ex2Id}/questions`).set("Authorization", `Bearer ${adminToken}`)
      .send({ questionNumber: 1, questionText: "Q", questionType: "SHORT_ANSWER", marks: 10 });
    await request(app).patch(`${BASE_EXAMS}/${ex2Id}/publish`).set("Authorization", `Bearer ${adminToken}`);

    const up2 = await request(app).post(`${BASE_UPLOAD}/upload`).set("Authorization", `Bearer ${stu2Tok}`)
      .field("examId", ex2Id)
      .attach("answerSheet", minimalPng(), { filename: "s2.png", contentType: "image/png" });
    const sheet2Id = up2.body.data.answerSheet.id;
    // evaluationStatus defaults to NOT_STARTED

    const res = await request(app).post(BASE).set("Authorization", `Bearer ${teacherToken}`)
      .send({ answerSheetId: sheet2Id });
    expect(res.status).toBe(422);

    // Cleanup
    await prisma.answerSheet.deleteMany({ where: { id: sheet2Id } });
    await prisma.exam.deleteMany({ where: { id: ex2Id } });
    const stu2 = await prisma.user.findFirst({ where: { email: stu2Email } });
    if (stu2) await prisma.user.delete({ where: { id: stu2.id } });
  });

  // ─── List reviews ──────────────────────────────────────────────────────────

  it("teacher can list reviews", async () => {
    const res = await request(app).get(BASE).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(res.body.data.reviews)).toBe(true);
  });

  it("can filter reviews by status", async () => {
    const res = await request(app).get(`${BASE}?status=PENDING_REVIEW`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.reviews.every((r: { status: string }) => r.status === "PENDING_REVIEW")).toBe(true);
  });

  // ─── Get review detail ─────────────────────────────────────────────────────

  it("teacher can get review detail", async () => {
    const res = await request(app).get(`${BASE}/${reviewId}`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.id).toBe(reviewId);
    expect(data.status).toBe("PENDING_REVIEW");
    expect(data.questions[0].criteria[0].aiScore).not.toBeNull();
    expect(data.questions[0].criteria[0].aiScore.similarityScore).toBeCloseTo(0.85);
    expect(data.actions).toHaveLength(1);
    expect(data.actions[0].actionType).toBe("CREATED");
  });

  it("student cannot get review detail", async () => {
    const res = await request(app).get(`${BASE}/${reviewId}`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  it("returns 404 for non-existent review", async () => {
    const res = await request(app).get(`${BASE}/00000000-0000-0000-0000-000000000000`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(404);
  });

  // ─── Get review by answer sheet ────────────────────────────────────────────

  it("teacher can get review by answer sheet ID", async () => {
    const res = await request(app).get(`${BASE_UPLOAD}/${answerSheetId}/review`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(reviewId);
  });

  // ─── Edit criterion mark ───────────────────────────────────────────────────

  it("teacher can edit a criterion mark", async () => {
    const res = await request(app)
      .patch(`${BASE}/${reviewId}/marks/${markId}`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ approvedMarks: 9, teacherNote: "Very good answer." });
    expect(res.status).toBe(200);
    const criterion = res.body.data.questions[0].criteria.find((c: { id: string }) => c.id === markId);
    expect(criterion.approvedMarks).toBeCloseTo(9);
    expect(criterion.teacherNote).toBe("Very good answer.");
  });

  it("rejects negative approved marks", async () => {
    const res = await request(app)
      .patch(`${BASE}/${reviewId}/marks/${markId}`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ approvedMarks: -1 });
    expect(res.status).toBe(400);
  });

  it("rejects marks above maximum", async () => {
    const res = await request(app)
      .patch(`${BASE}/${reviewId}/marks/${markId}`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ approvedMarks: 100 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceed/i);
  });

  it("student cannot edit marks", async () => {
    const res = await request(app)
      .patch(`${BASE}/${reviewId}/marks/${markId}`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ approvedMarks: 5 });
    expect(res.status).toBe(403);
  });

  // ─── Add comment ───────────────────────────────────────────────────────────

  it("teacher can add a comment", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/comment`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ comment: "Good effort overall." });
    expect(res.status).toBe(200);
    expect(res.body.data.teacherComment).toBe("Good effort overall.");
    // Audit log should have COMMENT_ADDED
    const hasCommentAction = res.body.data.actions.some(
      (a: { actionType: string }) => a.actionType === "COMMENT_ADDED"
    );
    expect(hasCommentAction).toBe(true);
  });

  it("rejects empty comment", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/comment`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ comment: "" });
    expect(res.status).toBe(400);
  });

  // ─── Request revision ──────────────────────────────────────────────────────

  it("teacher can request revision", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/request-revision`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ teacherComment: "Please re-run OCR on page 2." });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("NEEDS_REVISION");
    const hasAction = res.body.data.actions.some(
      (a: { actionType: string }) => a.actionType === "NEEDS_REVISION"
    );
    expect(hasAction).toBe(true);
  });

  it("rejects request-revision without comment", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/request-revision`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  // ─── Approve ───────────────────────────────────────────────────────────────

  it("teacher can approve a review with mark overrides", async () => {
    // Reset to PENDING_REVIEW first
    await prisma.teacherReview.update({ where: { id: reviewId }, data: { status: "PENDING_REVIEW" } });

    const secondMarkId = (await prisma.reviewedCriterionMark.findMany({ where: { reviewId } }))[1].id;

    const res = await request(app).patch(`${BASE}/${reviewId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teacherComment: "Reviewed and approved.",
        criterionOverrides: [
          { reviewedCriterionMarkId: markId, approvedMarks: 9, teacherNote: "Good answer." },
          { reviewedCriterionMarkId: secondMarkId, approvedMarks: 7, teacherNote: "Acceptable." },
        ],
      });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.status).toBe("APPROVED");
    expect(data.totalApprovedMarks).toBeCloseTo(16, 0);
    expect(data.reviewedAt).not.toBeNull();
    const approveAction = data.actions.find((a: { actionType: string }) => a.actionType === "APPROVED");
    expect(approveAction).toBeDefined();
  });

  it("prevents duplicate approval", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/approve`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already been approved/i);
  });

  it("cannot edit marks on an approved review", async () => {
    const res = await request(app)
      .patch(`${BASE}/${reviewId}/marks/${markId}`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ approvedMarks: 5 });
    expect(res.status).toBe(409);
  });

  // ─── Reject ────────────────────────────────────────────────────────────────

  it("cannot reject an approved review", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ rejectionReason: "OCR errors." });
    expect(res.status).toBe(409);
  });

  // ─── Reopen (admin) ────────────────────────────────────────────────────────

  it("admin can reopen an approved review", async () => {
    const res = await request(app).post(`${BASE}/${reviewId}/reopen`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ note: "Reopened for correction." });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("PENDING_REVIEW");
    expect(res.body.data.totalApprovedMarks).toBeNull();
    const reopenAction = res.body.data.actions.find(
      (a: { actionType: string }) => a.actionType === "REOPENED"
    );
    expect(reopenAction).toBeDefined();
  });

  it("teacher cannot reopen a review (admin only)", async () => {
    // First approve again so it can be reopened
    await prisma.teacherReview.update({ where: { id: reviewId }, data: { status: "APPROVED" } });

    const res = await request(app).post(`${BASE}/${reviewId}/reopen`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ note: "Trying to reopen." });
    expect(res.status).toBe(403);

    // Reset to PENDING for reject test
    await prisma.teacherReview.update({ where: { id: reviewId }, data: { status: "PENDING_REVIEW" } });
  });

  // ─── Reject flow ───────────────────────────────────────────────────────────

  it("teacher can reject a PENDING review with reason", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ rejectionReason: "OCR text is unreadable.", teacherComment: "Please resubmit." });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("REJECTED");
    expect(res.body.data.rejectionReason).toBe("OCR text is unreadable.");
    const rejectAction = res.body.data.actions.find(
      (a: { actionType: string }) => a.actionType === "REJECTED"
    );
    expect(rejectAction).toBeDefined();
  });

  it("rejects rejection without reason", async () => {
    const res = await request(app).patch(`${BASE}/${reviewId}/reject`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  // ─── Audit history ─────────────────────────────────────────────────────────

  it("full audit trail is preserved and includes all action types", async () => {
    const res = await request(app).get(`${BASE}/${reviewId}`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(200);
    const actionTypes = res.body.data.actions.map((a: { actionType: string }) => a.actionType);
    // Should contain at minimum: CREATED, MARK_EDITED, COMMENT_ADDED, NEEDS_REVISION,
    // APPROVED, REOPENED, REJECTED
    expect(actionTypes).toContain("CREATED");
    expect(actionTypes).toContain("MARK_EDITED");
    expect(actionTypes).toContain("COMMENT_ADDED");
    expect(actionTypes).toContain("APPROVED");
    expect(actionTypes).toContain("REOPENED");
    expect(actionTypes).toContain("REJECTED");
  });

  it("AI scores are never modified by teacher actions", async () => {
    const aiScores = await prisma.aiScore.findMany({ where: { answerSheetId } });
    // AI scores should still reflect original values
    const c1Score = aiScores.find(s => s.criterionId === criterionId);
    expect(Number(c1Score?.awardedMarks)).toBeCloseTo(8.5, 1);
  });
});
