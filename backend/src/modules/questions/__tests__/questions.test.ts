/**
 * Questions & Sub-questions API Integration Tests (Phase 3)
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

function uniqueEmail(prefix = "q_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}

function uniqueCode() {
  return `Q${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post(`${BASE_AUTH}/login`)
    .send({ email, password });
  if (!res.body.data?.token) throw new Error(`Login failed for ${email}`);
  return res.body.data.token as string;
}

describe("Questions API", () => {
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

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Create teacher
    teacherEmail = uniqueEmail("teacher");
    const teacherRes = await request(app)
      .post(`${BASE_ADMIN}/users`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Questions Teacher",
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
        fullName: "Questions Student",
        email: studentEmail,
        password: "Student@1234",
        confirmPassword: "Student@1234",
      });
    studentToken = await loginAs(studentEmail, "Student@1234");

    // Create subject
    const code = uniqueCode();
    const subjectRes = await request(app)
      .post(BASE_SUBJECTS)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Test Subject", code, language: "ENGLISH" });
    subjectId = subjectRes.body.data.subject.id;

    // Create exam
    const examRes = await request(app)
      .post(BASE_EXAMS)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        title: "Questions Test Exam",
        subjectId,
        academicYear: "2026",
        language: "ENGLISH",
        durationMinutes: 90,
        maxMarks: 100,
        passMarks: 40,
      });
    examId = examRes.body.data.exam.id;
  });

  afterAll(async () => {
    await prisma.exam.deleteMany({ where: { createdByUserId: teacherId } });
    await prisma.user.deleteMany({
      where: { email: { in: [teacherEmail, studentEmail] } },
    });
    await prisma.subject.deleteMany({ where: { id: subjectId } });
    await prisma.$disconnect();
  });

  // ── Question CRUD ────────────────────────────────────────────────────────────
  describe("Question CRUD", () => {
    let questionId: string;

    it("TEACHER can add a question to own exam", async () => {
      const res = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 1,
          questionText: "Describe photosynthesis.",
          questionType: "LONG_ANSWER",
          marks: 20,
          instructions: "Write at least 5 sentences.",
        });

      expect(res.status).toBe(201);
      expect(res.body.data.question.questionNumber).toBe(1);
      expect(res.body.data.question.marks).toBe("20");
      questionId = res.body.data.question.id;
    });

    it("STUDENT cannot add a question", async () => {
      const res = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          questionNumber: 2,
          questionText: "Hacked question.",
          questionType: "SHORT_ANSWER",
          marks: 5,
        });

      expect(res.status).toBe(403);
    });

    it("cannot add duplicate question number", async () => {
      const res = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 1,
          questionText: "Duplicate question.",
          questionType: "SHORT_ANSWER",
          marks: 5,
        });

      expect(res.status).toBe(409);
    });

    it("cannot add question that exceeds maxMarks", async () => {
      const res = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 2,
          questionText: "Big marks question.",
          questionType: "ESSAY",
          marks: 90, // 20 already used, 90 more = 110 > maxMarks 100
        });

      expect(res.status).toBe(422);
    });

    it("TEACHER can list questions", async () => {
      const res = await request(app)
        .get(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data.questions)).toBe(true);
      expect(res.body.data.questions.length).toBeGreaterThan(0);
    });

    it("TEACHER can update a question", async () => {
      const res = await request(app)
        .patch(`${BASE_EXAMS}/${examId}/questions/${questionId}`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ questionText: "Updated: Describe photosynthesis in detail." });

      expect(res.status).toBe(200);
      expect(res.body.data.question.questionText).toContain("Updated:");
    });

    it("TEACHER can delete a question from DRAFT exam", async () => {
      // Create a temp question to delete
      const addRes = await request(app)
        .post(`${BASE_EXAMS}/${examId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 99,
          questionText: "Temporary question.",
          questionType: "SHORT_ANSWER",
          marks: 5,
        });
      const tempQId = addRes.body.data.question.id;

      const delRes = await request(app)
        .delete(`${BASE_EXAMS}/${examId}/questions/${tempQId}`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(delRes.status).toBe(200);
    });

    it("cannot edit question on published exam", async () => {
      // Add a question and publish
      const pExamRes = await request(app)
        .post(BASE_EXAMS)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Published Exam for Question Test",
          subjectId,
          academicYear: "2026",
          language: "ENGLISH",
          durationMinutes: 60,
          maxMarks: 50,
          passMarks: 20,
        });
      const pExamId = pExamRes.body.data.exam.id;

      const qRes = await request(app)
        .post(`${BASE_EXAMS}/${pExamId}/questions`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          questionNumber: 1,
          questionText: "Published question.",
          questionType: "SHORT_ANSWER",
          marks: 10,
        });
      const pQId = qRes.body.data.question.id;

      await request(app)
        .patch(`${BASE_EXAMS}/${pExamId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`);

      const editRes = await request(app)
        .patch(`${BASE_EXAMS}/${pExamId}/questions/${pQId}`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ questionText: "Modified after publish." });

      expect(editRes.status).toBe(409);
    });

    // ── Sub-questions ────────────────────────────────────────────────────────
    describe("Sub-questions", () => {
      let subQuestionId: string;

      it("TEACHER can add a sub-question", async () => {
        const res = await request(app)
          .post(`${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions`)
          .set("Authorization", `Bearer ${teacherToken}`)
          .send({
            subNumber: "a",
            text: "Define the term 'chlorophyll'.",
            marks: 5,
          });

        expect(res.status).toBe(201);
        expect(res.body.data.subQuestion.subNumber).toBe("a");
        subQuestionId = res.body.data.subQuestion.id;
      });

      it("cannot add duplicate sub-number", async () => {
        const res = await request(app)
          .post(`${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions`)
          .set("Authorization", `Bearer ${teacherToken}`)
          .send({ subNumber: "a", text: "Duplicate.", marks: 5 });

        expect(res.status).toBe(409);
      });

      it("sub-question marks cannot exceed question marks", async () => {
        const res = await request(app)
          .post(`${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions`)
          .set("Authorization", `Bearer ${teacherToken}`)
          .send({ subNumber: "z", text: "Too many marks.", marks: 20 }); // 5 + 20 = 25 > question marks 20

        expect(res.status).toBe(422);
      });

      it("TEACHER can list sub-questions", async () => {
        const res = await request(app)
          .get(`${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions`)
          .set("Authorization", `Bearer ${teacherToken}`);

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.data.subQuestions)).toBe(true);
      });

      it("TEACHER can update a sub-question", async () => {
        const res = await request(app)
          .patch(
            `${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions/${subQuestionId}`
          )
          .set("Authorization", `Bearer ${teacherToken}`)
          .send({ text: "Updated: Define the term 'chlorophyll' with an example." });

        expect(res.status).toBe(200);
        expect(res.body.data.subQuestion.text).toContain("Updated:");
      });

      it("TEACHER can delete a sub-question", async () => {
        const res = await request(app)
          .delete(
            `${BASE_EXAMS}/${examId}/questions/${questionId}/sub-questions/${subQuestionId}`
          )
          .set("Authorization", `Bearer ${teacherToken}`);

        expect(res.status).toBe(200);
      });
    });
  });
});
