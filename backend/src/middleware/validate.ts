/**
 * Zod Validation Middleware
 *
 * Usage:
 *   router.post("/register", validate(registerSchema), authController.register)
 */

import { Request, Response, NextFunction } from "express";
import { ZodSchema, ZodError } from "zod";
import { sendError } from "../utils/apiResponse";

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = formatZodErrors(result.error);
      sendError(res, "Validation failed.", 422, errors);
      return;
    }

    // Replace req.body with the parsed (and coerced) value
    req.body = result.data;
    next();
  };
}

function formatZodErrors(error: ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const field = issue.path.join(".") || "_root";
    if (!errors[field]) errors[field] = [];
    errors[field].push(issue.message);
  }

  return errors;
}
