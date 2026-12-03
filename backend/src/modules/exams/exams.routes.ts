import { Router } from "express";
import * as examsController from "./exams.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { createExamSchema, updateExamSchema } from "./exams.validators";

const router = Router();

// All exam routes require TEACHER or ADMIN
router.use(authenticate, authorize("TEACHER", "ADMIN"));

router.get("/", examsController.listExams);
router.post("/", validate(createExamSchema), examsController.createExam);
router.get("/:id", examsController.getExam);
router.patch("/:id", validate(updateExamSchema), examsController.updateExam);
router.delete("/:id", examsController.deleteExam);

router.patch("/:id/publish", examsController.publishExam);
router.patch("/:id/unpublish", examsController.unpublishExam);

export { router as examsRouter };
