import { Router } from "express";
import * as adminController from "./admin.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  createUserSchema,
  updateUserSchema,
  changeRoleSchema,
  changeStatusSchema,
} from "./admin.validators";

const router = Router();

// All admin routes require ADMIN role
router.use(authenticate, authorize("ADMIN"));

router.get("/users", adminController.listUsers);
router.get("/users/:id", adminController.getUser);
router.post("/users", validate(createUserSchema), adminController.createUser);
router.patch(
  "/users/:id",
  validate(updateUserSchema),
  adminController.updateUser
);
router.patch(
  "/users/:id/role",
  validate(changeRoleSchema),
  adminController.changeRole
);
router.patch(
  "/users/:id/status",
  validate(changeStatusSchema),
  adminController.changeStatus
);
router.delete("/users/:id", adminController.deleteUser);

export { router as adminRouter };
