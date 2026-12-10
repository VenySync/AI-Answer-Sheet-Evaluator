/**
 * Results Routes — Phase 8
 *
 * Teacher/Admin:
 *   GET  /api/results/pending-publication
 *   GET  /api/results
 *   GET  /api/results/:id
 *   POST /api/results/:reviewId/publish
 *   POST /api/results/:id/withdraw
 *   POST /api/results/:id/feedback
 *
 * Student:
 *   GET  /api/student/results
 *   GET  /api/student/results/:id
 */
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import {
  publishHandler,
  withdrawHandler,
  feedbackHandler,
  getResultHandler,
  pendingPublicationHandler,
  listAllResultsHandler,
  studentListHandler,
  studentDetailHandler,
} from "./results.controller";

// ─── Teacher/Admin result management ─────────────────────────────────────────

export const resultsRouter = Router();
resultsRouter.use(authenticate);

/** Must come before /:id to avoid route conflict */
resultsRouter.get(
  "/pending-publication",
  authorize("TEACHER", "ADMIN"),
  pendingPublicationHandler
);

resultsRouter.get(
  "/",
  authorize("TEACHER", "ADMIN"),
  listAllResultsHandler
);

resultsRouter.get(
  "/:id",
  authorize("TEACHER", "ADMIN"),
  getResultHandler
);

resultsRouter.post(
  "/:reviewId/publish",
  authorize("TEACHER", "ADMIN"),
  publishHandler
);

resultsRouter.post(
  "/:id/withdraw",
  authorize("TEACHER", "ADMIN"),
  withdrawHandler
);

resultsRouter.post(
  "/:id/feedback",
  authorize("TEACHER", "ADMIN"),
  feedbackHandler
);

// ─── Student result access ────────────────────────────────────────────────────

export const studentResultsRouter = Router();
studentResultsRouter.use(authenticate, authorize("STUDENT"));

studentResultsRouter.get("/", studentListHandler);
studentResultsRouter.get("/:id", studentDetailHandler);
