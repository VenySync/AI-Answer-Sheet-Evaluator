import { Request, Response, NextFunction } from "express";
import { sendSuccess, sendError } from "../../utils/apiResponse";
import * as service from "./answer-sheets.service";
import { listAnswerSheetsQuerySchema } from "./answer-sheets.validators";
import { config } from "../../config";

// POST /api/answer-sheets/upload
export async function uploadAnswerSheet(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const file = req.file;
    if (!file) {
      sendError(res, "No file uploaded. Send a file in the 'answerSheet' field.", 400);
      return;
    }

    const examId = (req.body as { examId?: string }).examId;
    if (!examId) {
      sendError(res, "examId is required.", 400);
      return;
    }

    const sheet = await service.uploadAnswerSheet(
      {
        originalname: file.originalname,
        buffer: file.buffer,
        mimetype: file.mimetype,
        size: file.size,
      },
      examId,
      req.user!.id,
      req.user!.role
    );

    sendSuccess(res, "Answer sheet uploaded successfully.", { answerSheet: sheet }, 201);
  } catch (err) {
    next(err);
  }
}

// GET /api/answer-sheets
export async function listAnswerSheets(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = listAnswerSheetsQuerySchema.parse(req.query);
    const result = await service.listAnswerSheets(query, req.user!.id, req.user!.role);
    sendSuccess(res, "Answer sheets retrieved.", result);
  } catch (err) {
    next(err);
  }
}

// GET /api/answer-sheets/:id
export async function getAnswerSheet(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sheet = await service.getAnswerSheet(req.params.id, req.user!.id, req.user!.role);
    sendSuccess(res, "Answer sheet retrieved.", { answerSheet: sheet });
  } catch (err) {
    next(err);
  }
}

// GET /api/answer-sheets/:id/status
export async function getAnswerSheetStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = await service.getAnswerSheetStatus(req.params.id, req.user!.id, req.user!.role);
    sendSuccess(res, "Status retrieved.", status);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/answer-sheets/:id
export async function deleteAnswerSheet(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await service.deleteAnswerSheet(req.params.id, req.user!.id, req.user!.role);
    sendSuccess(res, "Answer sheet deleted.");
  } catch (err) {
    next(err);
  }
}

// GET /api/answer-sheets/:id/file  — stream file to authorized requester
export async function serveFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Fetch sheet to get storageKey (only for authorized users)
    const sheet = await service.getAnswerSheet(req.params.id, req.user!.id, req.user!.role);

    // We need the raw storageKey — fetch directly
    const { prisma } = await import("../../config/database");
    const raw = await prisma.answerSheet.findUnique({
      where: { id: req.params.id },
      select: { storageKey: true, originalFilename: true, mimeType: true },
    });

    if (!raw) {
      sendError(res, "File not found.", 404);
      return;
    }

    const { getFilePath } = await import("../../utils/storageService");
    const filePath = getFilePath(raw.storageKey);

    // Set headers so browser downloads or displays inline
    res.setHeader("Content-Type", raw.mimeType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(raw.originalFilename)}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    res.sendFile(filePath, { root: "/" }, (err) => {
      if (err) next(err);
    });

    void sheet; // silence unused warning — used for auth check above
    void config;
  } catch (err) {
    next(err);
  }
}
