import { Router } from "express";
import * as subjectsController from "./subjects.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { createSubjectSchema, updateSubjectSchema } from "./subjects.validators";

const router = Router();

// GET – TEACHER and ADMIN can list subjects
router.get("/", authenticate, authorize("TEACHER", "ADMIN"), subjectsController.listSubjects);

// POST / PATCH / DELETE – ADMIN only
router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validate(createSubjectSchema),
  subjectsController.createSubject
);

router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validate(updateSubjectSchema),
  subjectsController.updateSubject
);

router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  subjectsController.deleteSubject
);

export { router as subjectsRouter };
