/**
 * Questions routes — mounted under /api/exams/:examId/questions
 *
 * mergeParams: true is required so :examId is accessible in req.params
 * within this router.
 */
import { Router } from "express";
import * as questionsController from "./questions.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  createQuestionSchema,
  updateQuestionSchema,
  createSubQuestionSchema,
  updateSubQuestionSchema,
} from "./questions.validators";

const router = Router({ mergeParams: true });

router.use(authenticate, authorize("TEACHER", "ADMIN"));

// Questions
router.get("/", questionsController.listQuestions);
router.post("/", validate(createQuestionSchema), questionsController.createQuestion);
router.patch("/:qId", validate(updateQuestionSchema), questionsController.updateQuestion);
router.delete("/:qId", questionsController.deleteQuestion);

// Sub-questions
router.get("/:qId/sub-questions", questionsController.listSubQuestions);
router.post(
  "/:qId/sub-questions",
  validate(createSubQuestionSchema),
  questionsController.createSubQuestion
);
router.patch(
  "/:qId/sub-questions/:sid",
  validate(updateSubQuestionSchema),
  questionsController.updateSubQuestion
);
router.delete("/:qId/sub-questions/:sid", questionsController.deleteSubQuestion);

export { router as questionsRouter };
