/**
 * Global Error Handler Middleware
 *
 * Catches unhandled errors thrown from route handlers and
 * returns a consistent JSON error response without leaking
 * stack traces to the client.
 */

import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { config } from "../config";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  logger.error(err.message, { stack: err.stack });

  const statusCode = (err as { statusCode?: number }).statusCode ?? 500;

  res.status(statusCode).json({
    success: false,
    message:
      config.nodeEnv === "production" && statusCode === 500
        ? "An internal server error occurred."
        : err.message,
    ...(config.nodeEnv !== "production" && { stack: err.stack }),
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`,
  });
}
