/**
 * Evaluation Controller — Phase 6
 */
import { Request, Response, NextFunction } from "express";
import { getEvaluation, dispatchEvaluationJob } from "./evaluation.service";
import { Role } from "@prisma/client";

/** GET /api/answer-sheets/:id/evaluation */
export async function getEvaluationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const user = (req as { user?: { id: string; role: Role } }).user!;
    const data = await getEvaluation(id, user.id, user.role);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/** POST /api/answer-sheets/:id/evaluation/trigger
 *  Teacher or Admin can manually trigger re-evaluation.
 */
export async function triggerEvaluationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    // Fire-and-forget — respond immediately
    setImmediate(() => dispatchEvaluationJob(id).catch(() => null));
    res.status(202).json({
      success: true,
      message: "Evaluation job queued.",
    });
  } catch (err) {
    next(err);
  }
}
