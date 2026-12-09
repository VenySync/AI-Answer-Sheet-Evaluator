/**
 * Reviews Routes — Phase 7
 *
 * Mounted at:
 *   /api/reviews                         — collection endpoints
 *   /api/answer-sheets/:sheetId/review   — per-sheet convenience endpoint
 */
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import {
  createReviewHandler,
  listReviewsHandler,
  getReviewHandler,
  approveReviewHandler,
  rejectReviewHandler,
  requestRevisionHandler,
  editCriterionMarkHandler,
  addCommentHandler,
  reopenReviewHandler,
  getReviewBySheetHandler,
} from "./reviews.controller";

// ─── /api/reviews ─────────────────────────────────────────────────────────────

export const reviewsRouter = Router();

reviewsRouter.use(authenticate);

/** POST /api/reviews — create review from completed evaluation */
reviewsRouter.post(
  "/",
  authorize("TEACHER", "ADMIN"),
  createReviewHandler
);

/** GET /api/reviews — list reviews (teacher/admin) */
reviewsRouter.get(
  "/",
  authorize("TEACHER", "ADMIN"),
  listReviewsHandler
);

/** GET /api/reviews/:id — full review detail */
reviewsRouter.get("/:id", getReviewHandler);

/** PATCH /api/reviews/:id/approve */
reviewsRouter.patch(
  "/:id/approve",
  authorize("TEACHER", "ADMIN"),
  approveReviewHandler
);

/** PATCH /api/reviews/:id/reject */
reviewsRouter.patch(
  "/:id/reject",
  authorize("TEACHER", "ADMIN"),
  rejectReviewHandler
);

/** PATCH /api/reviews/:id/request-revision */
reviewsRouter.patch(
  "/:id/request-revision",
  authorize("TEACHER", "ADMIN"),
  requestRevisionHandler
);

/** PATCH /api/reviews/:id/marks/:markId — edit one criterion mark */
reviewsRouter.patch(
  "/:id/marks/:markId",
  authorize("TEACHER", "ADMIN"),
  editCriterionMarkHandler
);

/** POST /api/reviews/:id/comment */
reviewsRouter.post(
  "/:id/comment",
  authorize("TEACHER", "ADMIN"),
  addCommentHandler
);

/** POST /api/reviews/:id/reopen — admin only */
reviewsRouter.post(
  "/:id/reopen",
  authorize("ADMIN"),
  reopenReviewHandler
);

// ─── /api/answer-sheets/:sheetId/review ───────────────────────────────────────

export const sheetReviewRouter = Router({ mergeParams: true });

sheetReviewRouter.use(authenticate);

/** GET /api/answer-sheets/:sheetId/review */
sheetReviewRouter.get(
  "/",
  authorize("TEACHER", "ADMIN"),
  getReviewBySheetHandler
);
