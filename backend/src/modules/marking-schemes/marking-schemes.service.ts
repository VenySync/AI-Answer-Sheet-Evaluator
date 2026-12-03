import { prisma } from "../../config/database";
import { Role } from "@prisma/client";
import {
  CreateMarkingSchemeInput,
  UpdateMarkingSchemeInput,
  CreateCriterionInput,
  UpdateCriterionInput,
} from "./marking-schemes.validators";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function notFoundQuestion(): never {
  const err = new Error("Question not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function notFoundScheme(): never {
  const err = new Error("Marking scheme not found.");
  (err as { statusCode?: number }).statusCode = 404;
  throw err;
}

function notFoundCriterion(): never {
  const err = new Error("Marking criterion not found.");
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

const MARKING_SCHEME_SELECT = {
  id: true,
  questionId: true,
  description: true,
  totalMarks: true,
  createdAt: true,
  updatedAt: true,
  criteria: {
    select: {
      id: true,
      criterionText: true,
      description: true,
      marks: true,
      order: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { order: "asc" as const },
  },
} as const;

// ─── Marking Scheme ───────────────────────────────────────────────────────────

export async function getMarkingScheme(questionId: string) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  const scheme = await prisma.markingScheme.findUnique({
    where: { questionId },
    select: MARKING_SCHEME_SELECT,
  });

  if (!scheme) notFoundScheme();
  return scheme;
}

export async function createMarkingScheme(
  questionId: string,
  input: CreateMarkingSchemeInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  assertOwnerOrAdmin(question.exam, requestingUserId, requestingUserRole);

  if (question.exam.status !== "DRAFT") {
    const err = new Error("Marking schemes can only be added to DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Check if already exists
  const existing = await prisma.markingScheme.findUnique({ where: { questionId } });
  if (existing) {
    const err = new Error("This question already has a marking scheme. Use PATCH to update it.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  // Validate totalMarks <= question marks
  if (input.totalMarks > Number(question.marks)) {
    const err = new Error(
      `Marking scheme total marks (${input.totalMarks}) cannot exceed question marks (${question.marks}).`
    );
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.markingScheme.create({
    data: {
      questionId,
      description: input.description,
      totalMarks: input.totalMarks,
    },
    select: MARKING_SCHEME_SELECT,
  });
}

export async function updateMarkingScheme(
  questionId: string,
  input: UpdateMarkingSchemeInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  assertOwnerOrAdmin(question.exam, requestingUserId, requestingUserRole);

  if (question.exam.status !== "DRAFT") {
    const err = new Error("Marking schemes can only be updated on DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const scheme = await prisma.markingScheme.findUnique({ where: { questionId } });
  if (!scheme) notFoundScheme();

  if (input.totalMarks !== undefined && input.totalMarks > Number(question.marks)) {
    const err = new Error(
      `Marking scheme total marks (${input.totalMarks}) cannot exceed question marks (${question.marks}).`
    );
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.markingScheme.update({
    where: { questionId },
    data: {
      ...(input.description !== undefined && { description: input.description }),
      ...(input.totalMarks !== undefined && { totalMarks: input.totalMarks }),
    },
    select: MARKING_SCHEME_SELECT,
  });
}

// ─── Marking Criteria ─────────────────────────────────────────────────────────

const CRITERION_SELECT = {
  id: true,
  markingSchemeId: true,
  criterionText: true,
  description: true,
  marks: true,
  order: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function createCriterion(
  questionId: string,
  input: CreateCriterionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  assertOwnerOrAdmin(question.exam, requestingUserId, requestingUserRole);

  if (question.exam.status !== "DRAFT") {
    const err = new Error("Criteria can only be added to DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const scheme = await prisma.markingScheme.findUnique({
    where: { questionId },
    include: { criteria: { select: { marks: true } } },
  });
  if (!scheme) notFoundScheme();

  // Check total criteria marks don't exceed question marks
  const currentTotal = scheme.criteria.reduce((acc, c) => acc + Number(c.marks), 0);
  if (currentTotal + input.marks > Number(question.marks)) {
    const err = new Error(
      `Adding criterion (${input.marks} marks) would exceed question marks (${question.marks}). Current criteria total: ${currentTotal}.`
    );
    (err as { statusCode?: number }).statusCode = 422;
    throw err;
  }

  return prisma.markingCriterion.create({
    data: {
      markingSchemeId: scheme.id,
      criterionText: input.criterionText,
      description: input.description,
      marks: input.marks,
      order: input.order,
    },
    select: CRITERION_SELECT,
  });
}

export async function updateCriterion(
  questionId: string,
  criterionId: string,
  input: UpdateCriterionInput,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  assertOwnerOrAdmin(question.exam, requestingUserId, requestingUserRole);

  if (question.exam.status !== "DRAFT") {
    const err = new Error("Criteria can only be updated on DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const scheme = await prisma.markingScheme.findUnique({ where: { questionId } });
  if (!scheme) notFoundScheme();

  const criterion = await prisma.markingCriterion.findUnique({
    where: { id: criterionId },
  });
  if (!criterion || criterion.markingSchemeId !== scheme.id) notFoundCriterion();

  if (input.marks !== undefined) {
    const otherCriteria = await prisma.markingCriterion.findMany({
      where: { markingSchemeId: scheme.id, id: { not: criterionId } },
      select: { marks: true },
    });
    const otherTotal = otherCriteria.reduce((acc, c) => acc + Number(c.marks), 0);
    if (otherTotal + input.marks > Number(question.marks)) {
      const err = new Error(
        `Updated criterion marks (${input.marks}) would exceed question marks (${question.marks}). Other criteria total: ${otherTotal}.`
      );
      (err as { statusCode?: number }).statusCode = 422;
      throw err;
    }
  }

  return prisma.markingCriterion.update({
    where: { id: criterionId },
    data: {
      ...(input.criterionText !== undefined && { criterionText: input.criterionText }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.marks !== undefined && { marks: input.marks }),
      ...(input.order !== undefined && { order: input.order }),
    },
    select: CRITERION_SELECT,
  });
}

export async function deleteCriterion(
  questionId: string,
  criterionId: string,
  requestingUserId: string,
  requestingUserRole: Role
) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { exam: true },
  });
  if (!question) notFoundQuestion();

  assertOwnerOrAdmin(question.exam, requestingUserId, requestingUserRole);

  if (question.exam.status !== "DRAFT") {
    const err = new Error("Criteria can only be deleted from DRAFT exams.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const scheme = await prisma.markingScheme.findUnique({ where: { questionId } });
  if (!scheme) notFoundScheme();

  const criterion = await prisma.markingCriterion.findUnique({ where: { id: criterionId } });
  if (!criterion || criterion.markingSchemeId !== scheme.id) notFoundCriterion();

  await prisma.markingCriterion.delete({ where: { id: criterionId } });
}
