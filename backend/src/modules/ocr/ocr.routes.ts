/**
 * OCR Routes — Phase 5
 *
 * Mounted at /api/answer-sheets/:id/ocr via server.ts
 */
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { getOcrResultsHandler } from "./ocr.controller";

export const ocrRouter = Router({ mergeParams: true });

// All routes require authentication
ocrRouter.use(authenticate);

/**
 * GET /api/answer-sheets/:id/ocr
 * Returns OCR results for each page of an answer sheet.
 * Students: own sheets only. Teachers/Admins: any sheet.
 */
ocrRouter.get("/", getOcrResultsHandler);
