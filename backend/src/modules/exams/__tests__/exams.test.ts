/**
 * Exam API Integration Tests (Phase 3)
 *
 * Covers: subject CRUD, exam CRUD, publish/unpublish,
 *         RBAC (students/researchers blocked), draft-only delete.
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uniqueEmail(prefix = "exam_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}

function uniqueCode() {
  return `CODE${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post(`${BASE_AUTH}/login`)
    .send({ email, password });
  if (!res.body.data?.token) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(res.body)}`);
  }
  return res.body.data.token as string;
}

/** Create a teacher via admin and return { email, token } */
async function createTeacher(adminToken: string): Promise<{ email: string; token: string; id: string }> {
  const email = uniqueEmail("teacher");
  const res = await request(app)
    .post(`${BASE_ADMIN}/users`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      fullName: "Test Teacher",
      email,
      password: "Teacher@1234",
      role: "TEACHER",
      preferredLanguage: "ENGLISH",
    });
  const token = await loginAs(email, "Teacher@1234");
  return { email, token, id: res.body.data.user.id };
}

/** Create a subject and return its id */
async function createSubject(adminToken: string): Promise<string> {
  const code = uniqueCode();
  const res = await request(app)
    .post(BASE_SUBJECTS)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      name: "Test Subject",
      code,
      language: "ENGLISH",
    });
  return res.body.data.subject.id as string;
}

// ─── Test suite ───────────────────────────────────────────────────────────────

describe("Exam API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;
  let teacherEmail: string;
  let teacherToken: string;
  let teacherId: string;
  let studentToken: string;
  let studentEmail: string;
  let researcherToken: string;
  let researcherEmail: string;
  let subjectId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Create teacher
    const teacher = await createTeacher(adminToken);
    teacherEmail = teacher.email;
    teacherToken = teacher.token;
    teacherId = teacher.id;

    // Create researcher
    researcherEmail = uniqueEmail("researcher");
    await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Test Researcher",
        email: researcherEmail,
        password: "Researcher@1234",
        role: "RESEARCHER",
        preferredLanguage: "ENGLISH",
      });
    researcherToken = await loginAs(researcherEmail, "Researcher@1234");

    // Create student
    studentEmail = uniqueEmail("student");
    await request(app)
      .post(`${BASE_AUTH}/register`)
      .send({
        fullName: "Test Student",
        email: studentEmail,
        password: "Student@1234",
        confirmPassword: "Student@1234",
      });
    studentToken = await loginAs(studentEmail, "Student@1234");

    // Create a subject
    subjectId = await createSubject(adminToken);
  });

  afterAll(async () => {
    // Clean up test data - delete in correct order to respect FK constraints
    // 1. Delete all exams (questions/markingSchemes cascade via onDelete: Cascade)
    await prisma.exam.deleteMany({
      where: { subjectId },
    });
    // 2. Now safe to delete subject
    await prisma.subject.deleteMany({
      where: { id: subjectId },
    });
    // 3. Delete test users
    await prisma.user.deleteMany({
      where: {
        email: { in: [teacherEmail, researcherEmail, studentEmail] },
      },
    });
    await prisma.$disconnect();
  });

  // ── Subjects ────────────────────────────────────────────────────────────────
  describe("Subjects API", () => {
    let createdSubjectId: string;

    it("ADMIN can create a subject", async () => {
      const code = uniqueCode();
      const res = await request(app)
        .post(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Mathematics", code, language: "ENGLISH" });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.subject.code).toBe(code.toUpperCase());
      createdSubjectId = res.body.data.subject.id;
    });

    it("TEACHER can list subjects", async () => {
      const res = await request(app)
        .get(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.subjects)).toBe(true);
    });

    it("STUDENT cannot access subjects", async () => {
      const res = await request(app)
        .get(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    });

    it("STUDENT cannot create subjects", async () => {
      const res = await request(app)
        .post(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({ name: "Hacked Subject", code: "HACK001", language: "ENGLISH" });
      expect(res.status).toBe(403);
    });

    it("rejects duplicate subject code", async () => {
      const code = uniqueCode();
      await request(app)
        .post(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Subject A", code, language: "ENGLISH" });

      const res = await request(app)
        .post(BASE_SUBJECTS)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Subject B", code, language: "ENGLISH" });

      expect(res.status).toBe(409);
    });

    it("ADMIN can update a subject", async () => {
      const res = await request(app)
        .patch(`${BASE_SUBJECTS}/${createdSubjectId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Advanced Mathematics" });

      expect(res.status).toBe(200);
      expect(res.body.data.subject.name).toBe("Advanced Mathematics");
    });

    it("ADMIN can delete a subject with no exams", async () => {
      const res = await request(app)
        .delete(`${BASE_SUBJECTS}/${createdSubjectId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
    });
  });

  // ── Exam CRUD ────────────────────────────────────────────────────────────────
  describe("Exam CRUD", () => {
    let examId: string;

    it("TEACHER can create an exam", async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Midterm Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 90,
          maxMarks: 100,
          passMarks: 40,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.exam.status).toBe("DRAFT");
      expect(res.body.data.exam.title).toBe("Midterm Exam");
      examId = res.body.data.exam.id;
    });

    it("ADMIN can create an exam", async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Admin Created Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 50,
          passMarks: 20,
        });

      expect(res.status).toBe(201);
    });

    it("STUDENT cannot create an exam", async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          title: "Hacked Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 100,
          passMarks: 40,
        });

      expect(res.status).toBe(403);
    });

    it("RESEARCHER cannot create an exam", async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${researcherToken}`)
        .send({
          title: "Research Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 100,
          passMarks: 40,
        });

      expect(res.status).toBe(403);
    });

    it("rejects passMarks > maxMarks", async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Invalid Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 50,
          passMarks: 60,
        });

      expect(res.status).toBe(422);
    });

    it("TEACHER can get own exam", async () => {
      const res = await request(app)
        .get(`${BASE_EXAMS}/${examId}`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.exam.id).toBe(examId);
      expect(Array.isArray(res.body.data.exam.questions)).toBe(true);
    });

    it("returns 404 for non-existent exam", async () => {
      const res = await request(app)
        .get(`${BASE_EXAMS}/00000000-0000-0000-0000-000000000000`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(404);
    });

    it("TEACHER can list exams", async () => {
      const res = await request(app)
        .get(BASE_EXAMS)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.exams)).toBe(true);
    });

    it("TEACHER can update own DRAFT exam", async () => {
      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ title: "Updated Midterm Exam", durationMinutes: 120 });

      expect(res.status).toBe(200);
      expect(res.body.data.exam.title).toBe("Updated Midterm Exam");
      expect(res.body.data.exam.durationMinutes).toBe(120);
    });

    it("ADMIN can delete a DRAFT exam", async () => {
      // Create a temporary exam to delete
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          title: "Exam to Delete",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 30,
          maxMarks: 20,
          passMarks: 10,
        });
      const tempId = res.body.data.exam.id;

      const delRes = await request(app)
        .delete(`${BASE_EXAMS}/${tempId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);
    });

    it("TEACHER cannot delete an exam (only ADMIN can)", async () => {
      const res = await request(app)
        .delete(`${BASE_EXAMS}/${examId}`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(403);
    });
  });

  // ── Publish / Unpublish ──────────────────────────────────────────────────────
  describe("Exam publish / unpublish", () => {
    let examId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Publish Test Exam",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 100,
          passMarks: 40,
        });
      examId = res.body.data.exam.id;
    });

    it("cannot publish an exam with no questions", async () => {
      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(422);
      expect(res.body.message).toMatch(/no questions/i);
    });

    it("can publish after adding a question", async () => {
      // Add a question first
      await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 1,
          questionText: "What is 2 + 2?",
          questionType: "SHORT_ANSWER",
          marks: 10,
        });

      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.exam.status).toBe("PUBLISHED");
    });

    it("cannot publish an already published exam", async () => {
      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(409);
    });

    it("can unpublish a published exam", async () => {
      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}/unpublish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.exam.status).toBe("DRAFT");
    });

    it("cannot delete a published exam", async () => {
      // Re-publish first
      await request(app)
        .patch(`${BASE_EXAMS}/${examId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      const res = await request(app)
        .delete(`${BASE_EXAMS}/${examId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/DRAFT/);
    });
  });
});
