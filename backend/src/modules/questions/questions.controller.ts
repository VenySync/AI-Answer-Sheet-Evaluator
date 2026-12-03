import { Request, Response, NextFunction } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as questionsService from "./questions.service";
import { Role } from "@prisma/client";

// ─── Questions ────────────────────────────────────────────────────────────────

// GET /api/exams/:examId/questions
export async function listQuestions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const questions = await questionsService.listQuestions(req.params.examId);
    sendSuccess(res, "Questions retrieved.", { questions });
  } catch (err) {
    next(err);
  }
}

// POST /api/exams/:examId/questions
export async function createQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const question = await questionsService.createQuestion(
      req.params.examId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Question created.", { question }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/exams/:examId/questions/:qId
export async function updateQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const question = await questionsService.updateQuestion(
      req.params.examId,
      req.params.qId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Question updated.", { question });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/exams/:examId/questions/:qId
export async function deleteQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await questionsService.deleteQuestion(
      req.params.examId,
      req.params.qId,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Question deleted.");
  } catch (err) {
    next(err);
  }
}

// ─── Sub-questions ────────────────────────────────────────────────────────────

// GET /api/exams/:examId/questions/:qId/sub-questions
export async function listSubQuestions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subQuestions = await questionsService.listSubQuestions(
      req.params.examId,
      req.params.qId
    );
    sendSuccess(res, "Sub-questions retrieved.", { subQuestions });
  } catch (err) {
    next(err);
  }
}

// POST /api/exams/:examId/questions/:qId/sub-questions
export async function createSubQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subQuestion = await questionsService.createSubQuestion(
      req.params.examId,
      req.params.qId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Sub-question created.", { subQuestion }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/exams/:examId/questions/:qId/sub-questions/:sid
export async function updateSubQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subQuestion = await questionsService.updateSubQuestion(
      req.params.examId,
      req.params.qId,
      req.params.sid,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Sub-question updated.", { subQuestion });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/exams/:examId/questions/:qId/sub-questions/:sid
export async function deleteSubQuestion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await questionsService.deleteSubQuestion(
      req.params.examId,
      req.params.qId,
      req.params.sid,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Sub-question deleted.");
  } catch (err) {
    next(err);
  }
}
