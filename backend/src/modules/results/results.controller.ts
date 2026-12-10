/**
 * Results Controller — Phase 8
 */
import { Request, Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import {
  PublishResultBodySchema,
  WithdrawResultBodySchema,
  UpdateFeedbackBodySchema,
  StudentResultsQuerySchema,
  PendingPublicationQuerySchema,
} from "./results.validators";
import {
  publishResult,
  withdrawResult,
  updateFeedback,
  getResultDetail,
  listStudentResults,
  listPendingPublication,
  listAllResults,
} from "./results.service";

type User = { id: string; role: Role };
const user = (req: Request): User => (req as Request & { user: User }).user;

/** POST /api/results/:reviewId/publish */
export async function publishHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = PublishResultBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await publishResult(req.params.reviewId, parsed.data, id, role);
    res.status(201).json({ success: true, message: "Result published.", data });
  } catch (err) { next(err); }
}

/** POST /api/results/:id/withdraw */
export async function withdrawHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = WithdrawResultBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await withdrawResult(req.params.id, parsed.data, id, role);
    res.status(200).json({ success: true, message: "Result withdrawn.", data });
  } catch (err) { next(err); }
}

/** POST /api/results/:id/feedback */
export async function feedbackHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = UpdateFeedbackBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await updateFeedback(req.params.id, parsed.data.studentFeedback, id, role);
    res.status(200).json({ success: true, message: "Feedback updated.", data });
  } catch (err) { next(err); }
}

/** GET /api/results/:id */
export async function getResultHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id: actorId, role } = user(req);
    const data = await getResultDetail(req.params.id, actorId, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/results/pending-publication */
export async function pendingPublicationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = PendingPublicationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await listPendingPublication(parsed.data, id, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/results (teacher/admin — all published) */
export async function listAllResultsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = PendingPublicationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await listAllResults(parsed.data, id, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/student/results */
export async function studentListHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = StudentResultsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id } = user(req);
    const data = await listStudentResults(parsed.data, id);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/student/results/:id */
export async function studentDetailHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id: actorId, role } = user(req);
    const data = await getResultDetail(req.params.id, actorId, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}
