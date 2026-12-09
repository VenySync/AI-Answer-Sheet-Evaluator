/**
 * Evaluation Routes — Phase 6
 * Mounted at /api/answer-sheets/:id/evaluation via server.ts
 */
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import {
  getEvaluationHandler,
  triggerEvaluationHandler,
} from "./evaluation.controller";

export const evaluationRouter = Router({ mergeParams: true });

evaluationRouter.use(authenticate);

/** GET /api/answer-sheets/:id/evaluation — students (own), teachers, admins */
evaluationRouter.get("/", getEvaluationHandler);

/** POST /api/answer-sheets/:id/evaluation/trigger — teachers + admins only */
evaluationRouter.post(
  "/trigger",
  authorize("TEACHER", "ADMIN"),
  triggerEvaluationHandler
);
