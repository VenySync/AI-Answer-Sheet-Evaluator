/**
 * Internal Routes — Phase 5 + 6
 * Protected by shared INTERNAL_API_SECRET header.
 * Not guarded by JWT — machine-to-machine only.
 */
import { Router, Request, Response, NextFunction } from "express";
import { config } from "../../config";
import {
  ocrCallbackHandler,
  registerPagesHandler,
  evaluationCallbackHandler,
} from "./internal.controller";

export const internalRouter = Router();

function requireInternalSecret(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const secret = req.headers["x-internal-secret"];
  if (!secret || secret !== config.internalApiSecret) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: invalid or missing internal secret.",
    });
    return;
  }
  next();
}

internalRouter.use(requireInternalSecret);

internalRouter.post("/ocr-callback",         ocrCallbackHandler);
internalRouter.post("/register-pages",       registerPagesHandler);
internalRouter.post("/evaluation-callback",  evaluationCallbackHandler);
