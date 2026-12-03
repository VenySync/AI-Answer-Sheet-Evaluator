import { prisma } from "../../config/database";
import { QuestionType, Role } from "@prisma/client";
import {
  CreateQuestionInput,
  UpdateQuestionInput,
  CreateSubQuestionInput,
  UpdateSubQuestionInput,
} from "./questions.validators";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function notFoundExam(): never {
  const err = new Error("Exam not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function notFoundQuestion(): never {
  const err = new Error("Question not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function notFoundSubQuestion(): never {
  const err = new Error("Sub-question not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function forbidden(msg = "You do not have permission to modify this exam."): never {
  const err = new Error(msg);
  (err as { statusCode?: number }).statusCode = 403;
  throw err;
}

function assertOwnerOrAdmin(
  exam: { createdByUserId: string },
  requestingUserId: string,
  requestingUserRole: Role
) {
  if (requestingUserRole === "ADMIN") return;
  if (exam.createdByUserId !== requestingUserId) forbidden();
}

/** Sum of marks of all questions currently in an exam (excluding one question if updating). */
async function sumExistingQuestionMarks(
  examId: string,
  excludeQuestionId?: string
): Promise<number> {
  const questions = await prisma.question.findMany({
    where: { examId, ...(excludeQuestionId && { id: { not: excludeQuestionId } }) },
    select: { marks: true },
  });
  return questions.reduce((acc, q) => acc + Number(q.marks), 0);
}

// ─── Questions ────────────────────────────────────────────────────────────────

const QUESTION_SELECT = {
  id: true,
  examId: true,
  questionNumber: true,
  questionText: true,
  questionType: true,
  marks: true,
  instructions: true,
  createdAt: true,
  updatedAt: true,
  subQuestions: {
    select: { id: true, subNumber: true, text: true, marks: true, createdAt: true, updatedAt: true },
    orderBy: { subNumber: "asc" as const },
  },
} as const;

export async function listQuestions(examId: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  return prisma.question.findMany({
    where: { examId },
    select: QUESTION_SELECT,
    orderBy: { questionNumber: "asc" },
  });
}

export async function createQuestion(
  examId: string,
  input: CreateQuestionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Questions can only be added to DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Check if question number is unique within exam
  const existing = await prisma.question.findUnique({
    where: { examId_questionNumber: { examId, questionNumber: input.questionNumber } },
  });
  if (existing) {
    const err = new Error(`Question number ${input.questionNumber} already exists in this exam.`);
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Validate total marks will not exceed exam maxMarks
  const currentTotal = await sumExistingQuestionMarks(examId);
  if (currentTotal + input.marks > Number(exam.maxMarks)) {
    const err = new Error(
      `Adding this question (${input.marks} marks) would exceed the exam's max marks (${exam.maxMarks}). Current total: ${currentTotal}.`
    );
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.question.create({
    data: {
      examId,
      questionNumber: input.questionNumber,
      questionText: input.questionText,
      questionType: input.questionType as QuestionType,
      marks: input.marks,
      instructions: input.instructions,
    },
    select: QUESTION_SELECT,
  });
}

export async function updateQuestion(
  examId: string,
  questionId: string,
  input: UpdateQuestionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Questions can only be edited on DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const question = await prisma.question.findUnique({
    where: { id: questionId },
  });
  if (!question || question.examId !== examId) notFoundQuestion();

  // If changing question number, check uniqueness
  if (input.questionNumber !== undefined && input.questionNumber !== question.questionNumber) {
    const existing = await prisma.question.findUnique({
      where: { examId_questionNumber: { examId, questionNumber: input.questionNumber } },
    });
    if (existing) {
      const err = new Error(`Question number ${input.questionNumber} already exists in this exam.`);
      (err as { statusCode?: number }).statusCode = 409;
      throw err;
    }
  }

  // If changing marks, validate total stays within exam maxMarks
  if (input.marks !== undefined) {
    const currentTotal = await sumExistingQuestionMarks(examId, questionId);
    if (currentTotal + input.marks > Number(exam.maxMarks)) {
      const err = new Error(
        `Updating this question to ${input.marks} marks would exceed the exam's max marks (${exam.maxMarks}). Other questions total: ${currentTotal}.`
      );
      (err as { statusCode?: number }).statusCode = 422;
      throw err;
    }
  }

  return prisma.question.update({
    where: { id: questionId },
    data: {
      ...(input.questionNumber !== undefined && { questionNumber: input.questionNumber }),
      ...(input.questionText !== undefined && { questionText: input.questionText }),
      ...(input.questionType !== undefined && { questionType: input.questionType as QuestionType }),
      ...(input.marks !== undefined && { marks: input.marks }),
      ...(input.instructions !== undefined && { instructions: input.instructions }),
    },
    select: QUESTION_SELECT,
  });
}

export async function deleteQuestion(
  examId: string,
  questionId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Questions can only be deleted from DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question || question.examId !== examId) notFoundQuestion();

  await prisma.question.delete({ where: { id: questionId } });
}

// ─── Sub-questions ─────────────────────────────────────────────────────────────

const SUB_QUESTION_SELECT = {
  id: true,
  questionId: true,
  subNumber: true,
  text: true,
  marks: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listSubQuestions(examId: string, questionId: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question || question.examId !== examId) notFoundQuestion();

  return prisma.subQuestion.findMany({
    where: { questionId },
    select: SUB_QUESTION_SELECT,
    orderBy: { subNumber: "asc" },
  });
}

export async function createSubQuestion(
  examId: string,
  questionId: string,
  input: CreateSubQuestionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Sub-questions can only be added to DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question || question.examId !== examId) notFoundQuestion();

  // Check sub-number uniqueness
  const existing = await prisma.subQuestion.findUnique({
    where: { questionId_subNumber: { questionId, subNumber: input.subNumber } },
  });
  if (existing) {
    const err = new Error(`Sub-question "${input.subNumber}" already exists in this question.`);
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Validate sub-question marks <= question marks
  const existingSubs = await prisma.subQuestion.findMany({
    where: { questionId },
    select: { marks: true },
  });
  const subsTotal = existingSubs.reduce((acc, s) => acc + Number(s.marks), 0);
  if (subsTotal + input.marks > Number(question.marks)) {
    const err = new Error(
      `Sub-question marks (${input.marks}) would exceed the parent question's marks (${question.marks}). Current sub-total: ${subsTotal}.`
    );
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.subQuestion.create({
    data: { questionId, subNumber: input.subNumber, text: input.text, marks: input.marks },
    select: SUB_QUESTION_SELECT,
  });
}

export async function updateSubQuestion(
  examId: string,
  questionId: string,
  subQuestionId: string,
  input: UpdateSubQuestionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Sub-questions can only be edited on DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question || question.examId !== examId) notFoundQuestion();

  const subQuestion = await prisma.subQuestion.findUnique({ where: { id: subQuestionId } });
  if (!subQuestion || subQuestion.questionId !== questionId) notFoundSubQuestion();

  if (input.subNumber && input.subNumber !== subQuestion.subNumber) {
    const existing = await prisma.subQuestion.findUnique({
      where: { questionId_subNumber: { questionId, subNumber: input.subNumber } },
    });
    if (existing) {
      const err = new Error(`Sub-question "${input.subNumber}" already exists in this question.`);
      (err as { statusCode?: number }).statusCode = 409;
      throw err;
    }
  }

  if (input.marks !== undefined) {
    const otherSubs = await prisma.subQuestion.findMany({
      where: { questionId, id: { not: subQuestionId } },
      select: { marks: true },
    });
    const otherTotal = otherSubs.reduce((acc, s) => acc + Number(s.marks), 0);
    if (otherTotal + input.marks > Number(question.marks)) {
      const err = new Error(
        `Updated marks (${input.marks}) would exceed the parent question's marks (${question.marks}). Other sub-total: ${otherTotal}.`
      );
      (err as { statusCode?: number }).statusCode = 422;
      throw err;
    }
  }

  return prisma.subQuestion.update({
    where: { id: subQuestionId },
    data: {
      ...(input.subNumber !== undefined && { subNumber: input.subNumber }),
      ...(input.text !== undefined && { text: input.text }),
      ...(input.marks !== undefined && { marks: input.marks }),
    },
    select: SUB_QUESTION_SELECT,
  });
}

export async function deleteSubQuestion(
  examId: string,
  questionId: string,
  subQuestionId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) notFoundExam();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Sub-questions can only be deleted from DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const question = await prisma.question.findUnique({ where: { id: questionId } });
  if (!question || question.examId !== examId) notFoundQuestion();

  const subQuestion = await prisma.subQuestion.findUnique({ where: { id: subQuestionId } });
  if (!subQuestion || subQuestion.questionId !== questionId) notFoundSubQuestion();

  await prisma.subQuestion.delete({ where: { id: subQuestionId } });
}
