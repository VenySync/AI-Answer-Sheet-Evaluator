/**
 * Marking Scheme API Integration Tests (Phase 3)
 *
 * Run:  npm test
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";

const BASE_AUTH = "/api/auth";
const BASE_ADMIN = "/api/admin";
const BASE_SUBJECTS = "/api/subjects";
const BASE_EXAMS = "/api/exams";
const BASE_QUESTIONS = "/api/questions";

function uniqueEmail(prefix = "ms_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}

function uniqueCode() {
  return `MS${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post(`${BASE_AUTH}/login`)
    .send({ email, password });
  if (!res.body.data?.token) throw new Error(`Login failed for ${email}`);
  return res.body.data.token as string;
}

describe("Marking Scheme API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;
  let teacherEmail: string;
  let teacherToken: string;
  let teacherId: string;
  let studentToken: string;
  let studentEmail: string;
  let subjectId: string;
  let examId: string;
  let questionId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Create teacher
    teacherEmail = uniqueEmail("teacher");
    const teacherRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "MS Teacher",
        email: teacherEmail,
        password: "Teacher@1234",
        role: "TEACHER",
        preferredLanguage: "ENGLISH",
      });
    teacherId = teacherRes.body.data.user.id;
    teacherToken = await loginAs(teacherEmail, "Teacher@1234");

    // Create student
    studentEmail = uniqueEmail("student");
    await request(app)
      .post(`${BASE_AUTH}/register`)
      .send({
        fullName: "MS Student",
        email: studentEmail,
        password: "Student@1234",
        confirmPassword: "Student@1234",
      });
    studentToken = await loginAs(studentEmail, "Student@1234");

    // Create subject and exam
    const code = uniqueCode();
    const subjectRes = await request(app)
      .post(BASE_SUBJECTS)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "MS Subject", code, language: "ENGLISH" });
    subjectId = subjectRes.body.data.subject.id;

    const examRes = await request(app)
      .post(BASE_EXAMS)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        title: "MS Test Exam",
        subjectId,
        academicYear: "2026",
        language: "ENGLISH",
        durationMinutes: 60,
        maxMarks: 100,
        passMarks: 40,
      });
    examId = examRes.body.data.exam.id;

    // Add a question
    const questionRes = await request(app)
      .post(`${BASE_EXAMS}/${examId}/questions`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        questionNumber: 1,
        questionText: "Explain gravity.",
        questionType: "LONG_ANSWER",
        marks: 30,
      });
    questionId = questionRes.body.data.question.id;
  });

  afterAll(async () => {
    await prisma.exam.deleteMany({ where: { createdByUserId: teacherId } });
    await prisma.user.deleteMany({
      where: { email: { in: [teacherEmail, studentEmail] } },
    });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.$disconnect();
  });

  // ── Marking Scheme CRUD ──────────────────────────────────────────────────────
  describe("Marking Scheme CRUD", () => {
    it("STUDENT cannot create a marking scheme", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme`)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ totalMarks: 30 });

      expect(res.status).toBe(403);
    });

    it("TEACHER can create a marking scheme", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ description: "Standard marking scheme", totalMarks: 30 });

      expect(res.status).toBe(201);
      expect(res.body.data.scheme.questionId).toBe(questionId);
      expect(res.body.data.scheme.totalMarks).toBe("30");
      expect(Array.isArray(res.body.data.scheme.criteria)).toBe(true);
    });

    it("cannot create duplicate marking scheme for same question", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ totalMarks: 30 });

      expect(res.status).toBe(409);
    });

    it("totalMarks cannot exceed question marks", async () => {
      // Create a fresh question for this test
      const qRes = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 2,
          questionText: "Second question.",
          questionType: "SHORT_ANSWER",
          marks: 10,
        });
      const freshQId = qRes.body.data.question.id;

      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${freshQId}/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ totalMarks: 20 }); // 20 > 10

      expect(res.status).toBe(422);
    });

    it("TEACHER can get a marking scheme", async () => {
      const res = await request(app)
        .get(`${BASE_QUESTIONS}/${questionId}/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.scheme.questionId).toBe(questionId);
    });

    it("TEACHER can update a marking scheme", async () => {
      const res = await request(app)
        .patch(`${BASE_QUESTIONS}/${questionId}/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ description: "Updated description" });

      expect(res.status).toBe(200);
      expect(res.body.data.scheme.description).toBe("Updated description");
    });

    it("returns 404 for non-existent question's marking scheme", async () => {
      const res = await request(app)
        .get(`${BASE_QUESTIONS}/00000000-0000-0000-0000-000000000000/marking-scheme`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(404);
    });
  });

  // ── Criteria CRUD ────────────────────────────────────────────────────────────
  describe("Marking Criteria CRUD", () => {
    let criterionId: string;

    it("TEACHER can add a criterion", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          criterionText: "Correctly defines gravity",
          description: "Must reference Newton's law",
          marks: 10,
          order: 1,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.criterion.criterionText).toBe("Correctly defines gravity");
      criterionId = res.body.data.criterion.id;
    });

    it("STUDENT cannot add a criterion", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria`)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          criterionText: "Hacked criterion",
          marks: 5,
          order: 2,
        });

      expect(res.status).toBe(403);
    });

    it("criterion marks cannot exceed question marks", async () => {
      const res = await request(app)
        .post(`${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          criterionText: "Too many marks",
          marks: 25, // 10 already used + 25 = 35 > 30
          order: 2,
        });

      expect(res.status).toBe(422);
    });

    it("TEACHER can update a criterion", async () => {
      const res = await request(app)
        .patch(
          `${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria/${criterionId}`
        )
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ criterionText: "Updated criterion text", order: 1 });

      expect(res.status).toBe(200);
      expect(res.body.data.criterion.criterionText).toBe("Updated criterion text");
    });

    it("TEACHER can delete a criterion", async () => {
      const res = await request(app)
        .delete(
          `${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria/${criterionId}`
        )
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
    });

    it("returns 404 for non-existent criterion", async () => {
      const res = await request(app)
        .delete(
          `${BASE_QUESTIONS}/${questionId}/marking-scheme/criteria/00000000-0000-0000-0000-000000000000`
        )
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(404);
    });
  });
});
