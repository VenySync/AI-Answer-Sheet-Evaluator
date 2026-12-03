import { Request, Response, NextFunction } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as examsService from "./exams.service";
import { listExamsQuerySchema } from "./exams.validators";
import { Role } from "@prisma/client";

// GET /api/exams
export async function listExams(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = listExamsQuerySchema.parse(req.query);
    const result = await examsService.listExams(query);
    sendSuccess(res, "Exams retrieved.", result);
  } catch (err) {
    next(err);
  }
}

// POST /api/exams
export async function createExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exam = await examsService.createExam(req.body, req.user!.id);
    sendSuccess(res, "Exam created.", { exam }, 201);
  } catch (err) {
    next(err);
  }
}

// GET /api/exams/:id
export async function getExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exam = await examsService.getExamById(req.params.id);
    sendSuccess(res, "Exam retrieved.", { exam });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/exams/:id
export async function updateExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exam = await examsService.updateExam(
      req.params.id,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Exam updated.", { exam });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/exams/:id
export async function deleteExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await examsService.deleteExam(
      req.params.id,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Exam deleted.");
  } catch (err) {
    next(err);
  }
}

// PATCH /api/exams/:id/publish
export async function publishExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exam = await examsService.publishExam(
      req.params.id,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Exam published.", { exam });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/exams/:id/unpublish
export async function unpublishExam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exam = await examsService.unpublishExam(
      req.params.id,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Exam unpublished.", { exam });
  } catch (err) {
    next(err);
  }
}
