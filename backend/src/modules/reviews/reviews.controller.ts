/**
 * Reviews Controller — Phase 7
 */
import { Request, Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import {
  CreateReviewBodySchema,
  ApproveReviewBodySchema,
  RejectReviewBodySchema,
  RequestRevisionBodySchema,
  AddCommentBodySchema,
  EditCriterionMarkBodySchema,
  ListReviewsQuerySchema,
} from "./reviews.validators";
import {
  createReview,
  getReviewDetail,
  listReviews,
  approveReview,
  rejectReview,
  requestRevision,
  editCriterionMark,
  addComment,
  reopenReview,
  getReviewBySheet,
} from "./reviews.service";

type AuthedRequest = Request & { user: { id: string; role: Role } };
function user(req: Request): { id: string; role: Role } {
  return (req as AuthedRequest).user;
}

/** POST /api/reviews */
export async function createReviewHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = CreateReviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await createReview(parsed.data.answerSheetId, id, role);
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/reviews */
export async function listReviewsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ListReviewsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await listReviews(parsed.data, id, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/reviews/:id */
export async function getReviewHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id: actorId, role } = user(req);
    const data = await getReviewDetail(req.params.id, actorId, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/answer-sheets/:sheetId/review */
export async function getReviewBySheetHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id: actorId, role } = user(req);
    const data = await getReviewBySheet(req.params.sheetId, actorId, role);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** PATCH /api/reviews/:id/approve */
export async function approveReviewHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ApproveReviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await approveReview(req.params.id, parsed.data, id, role);
    res.status(200).json({ success: true, message: "Review approved.", data });
  } catch (err) { next(err); }
}

/** PATCH /api/reviews/:id/reject */
export async function rejectReviewHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = RejectReviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await rejectReview(req.params.id, parsed.data, id, role);
    res.status(200).json({ success: true, message: "Review rejected.", data });
  } catch (err) { next(err); }
}

/** PATCH /api/reviews/:id/request-revision */
export async function requestRevisionHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = RequestRevisionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await requestRevision(req.params.id, parsed.data.teacherComment, id, role);
    res.status(200).json({ success: true, message: "Revision requested.", data });
  } catch (err) { next(err); }
}

/** PATCH /api/reviews/:id/marks/:markId */
export async function editCriterionMarkHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = EditCriterionMarkBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await editCriterionMark(
      req.params.id,
      req.params.markId,
      parsed.data.approvedMarks,
      parsed.data.teacherNote,
      id,
      role
    );
    res.status(200).json({ success: true, message: "Mark updated.", data });
  } catch (err) { next(err); }
}

/** POST /api/reviews/:id/comment */
export async function addCommentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = AddCommentBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await addComment(req.params.id, parsed.data.comment, id, role);
    res.status(200).json({ success: true, message: "Comment added.", data });
  } catch (err) { next(err); }
}

/** POST /api/reviews/:id/reopen  (admin only) */
export async function reopenReviewHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, role } = user(req);
    const note = typeof req.body?.note === "string" ? req.body.note : undefined;
    const data = await reopenReview(req.params.id, note, id, role);
    res.status(200).json({ success: true, message: "Review reopened.", data });
  } catch (err) { next(err); }
}
