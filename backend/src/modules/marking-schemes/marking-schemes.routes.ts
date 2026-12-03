import { Router } from "express";
import * as markingSchemesController from "./marking-schemes.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  createMarkingSchemeSchema,
  updateMarkingSchemeSchema,
  createCriterionSchema,
  updateCriterionSchema,
} from "./marking-schemes.validators";

const router = Router({ mergeParams: true });

router.use(authenticate, authorize("TEACHER", "ADMIN"));

router.get("/", markingSchemesController.getMarkingScheme);

router.post(
  "/",
  validate(createMarkingSchemeSchema),
  markingSchemesController.createMarkingScheme
);

router.patch(
  "/",
  validate(updateMarkingSchemeSchema),
  markingSchemesController.updateMarkingScheme
);

router.post(
  "/criteria",
  validate(createCriterionSchema),
  markingSchemesController.createCriterion
);

router.patch(
  "/criteria/:cId",
  validate(updateCriterionSchema),
  markingSchemesController.updateCriterion
);

router.delete("/criteria/:cId", markingSchemesController.deleteCriterion);

export { router as markingSchemesRouter };
