/**
 * Authorization Middleware (RBAC)
 *
 * Usage:
 *   router.get("/admin/users", authenticate, authorize("ADMIN"), handler)
 *   router.get("/shared", authenticate, authorize("ADMIN", "TEACHER"), handler)
 */

import { Request, Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import { sendError } from "../utils/apiResponse";

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, "Authentication required.", 401);
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      sendError(
        res,
        `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
        403
      );
      return;
    }

    next();
  };
}
