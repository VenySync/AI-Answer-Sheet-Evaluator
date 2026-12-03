import { Request, Response, NextFunction } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as subjectsService from "./subjects.service";

// GET /api/subjects
export async function listSubjects(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subjects = await subjectsService.listSubjects();
    sendSuccess(res, "Subjects retrieved.", { subjects });
  } catch (err) {
    next(err);
  }
}

// POST /api/subjects
export async function createSubject(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subject = await subjectsService.createSubject(req.body);
    sendSuccess(res, "Subject created.", { subject }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/subjects/:id
export async function updateSubject(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const subject = await subjectsService.updateSubject(req.params.id, req.body);
    sendSuccess(res, "Subject updated.", { subject });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/subjects/:id
export async function deleteSubject(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await subjectsService.deleteSubject(req.params.id);
    sendSuccess(res, "Subject deleted.");
  } catch (err) {
    next(err);
  }
}
