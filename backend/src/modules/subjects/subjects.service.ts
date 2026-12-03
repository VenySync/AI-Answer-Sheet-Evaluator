import { prisma } from "../../config/database";
import { Language } from "@prisma/client";
import { CreateSubjectInput, UpdateSubjectInput } from "./subjects.validators";

const SUBJECT_SELECT = {
  id: true,
  name: true,
  code: true,
  description: true,
  language: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listSubjects() {
  return prisma.subject.findMany({
    select: SUBJECT_SELECT,
    orderBy: { name: "asc" },
  });
}

export async function getSubjectById(id: string) {
  const subject = await prisma.subject.findUnique({
    where: { id },
    select: SUBJECT_SELECT,
  });

  if (!subject) {
    const err = new Error("Subject not found.");
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  return subject;
}

export async function createSubject(input: CreateSubjectInput) {
  const existing = await prisma.subject.findUnique({
    where: { code: input.code.toUpperCase() },
  });

  if (existing) {
    const err = new Error(`Subject with code "${input.code.toUpperCase()}" already exists.`);
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  return prisma.subject.create({
    data: {
      name: input.name,
      code: input.code.toUpperCase(),
      description: input.description,
      language: input.language as Language,
    },
    select: SUBJECT_SELECT,
  });
}

export async function updateSubject(id: string, input: UpdateSubjectInput) {
  await getSubjectById(id);

  if (input.code) {
    const existing = await prisma.subject.findUnique({
      where: { code: input.code.toUpperCase() },
    });
    if (existing && existing.id !== id) {
      const err = new Error(`Subject with code "${input.code.toUpperCase()}" already exists.`);
      (err as { statusCode?: number }).statusCode = 409;
      throw err;
    }
  }

  return prisma.subject.update({
    where: { id },
    data: {
      ...(input.name && { name: input.name }),
      ...(input.code && { code: input.code.toUpperCase() }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.language && { language: input.language as Language }),
    },
    select: SUBJECT_SELECT,
  });
}

export async function deleteSubject(id: string) {
  await getSubjectById(id);

  // Check if any exam references this subject
  const examCount = await prisma.exam.count({ where: { subjectId: id } });
  if (examCount > 0) {
    const err = new Error(
      "Cannot delete subject: it has associated exams. Remove or reassign those exams first."
    );
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  await prisma.subject.delete({ where: { id } });
}
