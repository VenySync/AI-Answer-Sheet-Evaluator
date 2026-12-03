import { Request, Response, NextFunction } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as markingSchemesService from "./marking-schemes.service";
import { Role } from "@prisma/client";

// GET /api/questions/:questionId/marking-scheme
export async function getMarkingScheme(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scheme = await markingSchemesService.getMarkingScheme(req.params.questionId);
    sendSuccess(res, "Marking scheme retrieved.", { scheme });
  } catch (err) {
    next(err);
  }
}

// POST /api/questions/:questionId/marking-scheme
export async function createMarkingScheme(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scheme = await markingSchemesService.createMarkingScheme(
      req.params.questionId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Marking scheme created.", { scheme }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/questions/:questionId/marking-scheme
export async function updateMarkingScheme(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scheme = await markingSchemesService.updateMarkingScheme(
      req.params.questionId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Marking scheme updated.", { scheme });
  } catch (err) {
    next(err);
  }
}

// POST /api/questions/:questionId/marking-scheme/criteria
export async function createCriterion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const criterion = await markingSchemesService.createCriterion(
      req.params.questionId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Criterion added.", { criterion }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/questions/:questionId/marking-scheme/criteria/:cId
export async function updateCriterion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const criterion = await markingSchemesService.updateCriterion(
      req.params.questionId,
      req.params.cId,
      req.body,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Criterion updated.", { criterion });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/questions/:questionId/marking-scheme/criteria/:cId
export async function deleteCriterion(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await markingSchemesService.deleteCriterion(
      req.params.questionId,
      req.params.cId,
      req.user!.id,
      req.user!.role as Role
    );
    sendSuccess(res, "Criterion deleted.");
  } catch (err) {
    next(err);
  }
}
