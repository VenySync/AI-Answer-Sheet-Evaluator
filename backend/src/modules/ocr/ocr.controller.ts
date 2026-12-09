/**
 * OCR Controller — Phase 5
 */
import { Request, Response, NextFunction } from "express";
import { getOcrResults } from "./ocr.service";
import { Role } from "@prisma/client";

/** GET /api/answer-sheets/:id/ocr */
export async function getOcrResultsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const user = (req as { user?: { id: string; role: Role } }).user!;

    const data = await getOcrResults(id, user.id, user.role);

    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
