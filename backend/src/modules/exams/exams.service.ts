import { prisma } from "../../config/database";
import { Language, ExamStatus, Role } from "@prisma/client";
import { CreateExamInput, UpdateExamInput, ListExamsQuery } from "./exams.validators";

const EXAM_SELECT = {
  id: true,
  title: true,
  description: true,
  subjectId: true,
  createdByUserId: true,
  academicYear: true,
  language: true,
  durationMinutes: true,
  startDate: true,
  endDate: true,
  maxMarks: true,
  passMarks: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  subject: {
    select: { id: true, name: true, code: true },
  },
  createdBy: {
    select: { id: true, fullName: true, email: true },
  },
} as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function notFound(): never {
  const err = new Error("Exam not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function forbidden(msg = "You do not have permission to modify this exam."): never {
  const err = new Error(msg);
  (err as { statusCode?: number }).statusCode = 403;
  throw err;
}

/** Only the creator (TEACHER) or any ADMIN can modify an exam. */
function assertOwnerOrAdmin(
  exam: { createdByUserId: string },
  requestingUserId: string,
  requestingUserRole: Role
) {
  if (requestingUserRole === "ADMIN") return;
  if (exam.createdByUserId !== requestingUserId) {
    forbidden();
  }
}

// ─── Service methods ──────────────────────────────────────────────────────────

export async function listExams(query: ListExamsQuery) {
  const { page, limit, status, subjectId, language, search } = query;
  const skip = (page - 1) * limit;

  const where = {
    ...(status && { status: status as ExamStatus }),
    ...(subjectId && { subjectId }),
    ...(language && { language: language as Language }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: "insensitive" as const } },
        { academicYear: { contains: search, mode: "insensitive" as const } },
      ],
    }),
  };

  const [exams, total] = await Promise.all([
    prisma.exam.findMany({
      where,
      select: EXAM_SELECT,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.exam.count({ where }),
  ]);

  return { exams, total, page, totalPages: Math.ceil(total / limit) };
}

export async function getExamById(id: string) {
  const exam = await prisma.exam.findUnique({
    where: { id },
    select: {
      ...EXAM_SELECT,
      questions: {
        select: {
          id: true,
          questionNumber: true,
          questionText: true,
          questionType: true,
          marks: true,
          instructions: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { subQuestions: true } },
        },
        orderBy: { questionNumber: "asc" },
      },
    },
  });

  if (!exam) notFound();
  return exam;
}

export async function createExam(
  input: CreateExamInput,
  createdByUserId: string
) {
  // Verify subject exists
  const subject = await prisma.subject.findUnique({ where: { id: input.subjectId } });
  if (!subject) {
    const err = new Error("Subject not found.");
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  return prisma.exam.create({
    data: {
      title: input.title,
      description: input.description,
      subjectId: input.subjectId,
      createdByUserId,
      academicYear: input.academicYear,
      language: input.language as Language,
      durationMinutes: input.durationMinutes,
      startDate: input.startDate ? new Date(input.startDate) : null,
      endDate: input.endDate ? new Date(input.endDate) : null,
      maxMarks: input.maxMarks,
      passMarks: input.passMarks,
      status: "DRAFT",
    },
    select: EXAM_SELECT,
  });
}

export async function updateExam(
  id: string,
  input: UpdateExamInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Only DRAFT exams can be edited.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  if (input.subjectId) {
    const subject = await prisma.subject.findUnique({ where: { id: input.subjectId } });
    if (!subject) {
      const err = new Error("Subject not found.");
      (err as { statusCode?: number }).statusCode = 404;
      throw err;
    }
  }

  // If updating marks, validate passMarks vs maxMarks
  const newMaxMarks = input.maxMarks !== undefined ? input.maxMarks : Number(exam.maxMarks);
  const newPassMarks = input.passMarks !== undefined ? input.passMarks : Number(exam.passMarks);
  if (newPassMarks > newMaxMarks) {
    const err = new Error("Pass marks cannot exceed max marks.");
    (err as { statusCode?: number }).statusCode = 400;
    throw err;
  }

  return prisma.exam.update({
    where: { id },
    data: {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.subjectId !== undefined && { subjectId: input.subjectId }),
      ...(input.academicYear !== undefined && { academicYear: input.academicYear }),
      ...(input.language !== undefined && { language: input.language as Language }),
      ...(input.durationMinutes !== undefined && { durationMinutes: input.durationMinutes }),
      ...(input.startDate !== undefined && { startDate: input.startDate ? new Date(input.startDate) : null }),
      ...(input.endDate !== undefined && { endDate: input.endDate ? new Date(input.endDate) : null }),
      ...(input.maxMarks !== undefined && { maxMarks: input.maxMarks }),
      ...(input.passMarks !== undefined && { passMarks: input.passMarks }),
    },
    select: EXAM_SELECT,
  });
}

export async function deleteExam(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();

  if (requestingUserRole !== "ADMIN") {
    forbidden("Only ADMINs can delete exams.");
  }

  if (exam.status !== "DRAFT") {
    const err = new Error("Only DRAFT exams can be deleted.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  await prisma.exam.delete({ where: { id } });
}

export async function publishExam(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "DRAFT") {
    const err = new Error("Only DRAFT exams can be published.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Must have at least 1 question
  const questionCount = await prisma.question.count({ where: { examId: id } });
  if (questionCount === 0) {
    const err = new Error("Cannot publish an exam with no questions. Add at least one question first.");
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.exam.update({
    where: { id },
    data: { status: "PUBLISHED" },
    select: EXAM_SELECT,
  });
}

export async function unpublishExam(
  id: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const exam = await prisma.exam.findUnique({ where: { id } });
  if (!exam) notFound();

  assertOwnerOrAdmin(exam, requestingUserId, requestingUserRole);

  if (exam.status !== "PUBLISHED") {
    const err = new Error("Only PUBLISHED exams can be unpublished.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  return prisma.exam.update({
    where: { id },
    data: { status: "DRAFT" },
    select: EXAM_SELECT,
  });
}
