/**
 * Internal Routes — Phase 5
 *
 * Protected by shared INTERNAL_API_SECRET header.
 * Not guarded by JWT — this is machine-to-machine only.
 */
import { Router, Request, Response, NextFunction } from "express";
import { config } from "../../config";
import { ocrCallbackHandler, registerPagesHandler } from "./internal.controller";

export const internalRouter = Router();

/**
 * Middleware: verify x-internal-secret header.
 * Rejects with 401 if the secret does not match.
 */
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

// All internal routes require the shared secret
internalRouter.use(requireInternalSecret);

internalRouter.post("/ocr-callback", ocrCallbackHandler);
internalRouter.post("/register-pages", registerPagesHandler);
