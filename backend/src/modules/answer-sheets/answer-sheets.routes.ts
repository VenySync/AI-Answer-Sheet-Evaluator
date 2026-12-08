import { Router } from "express";
import multer from "multer";
import { authenticate } from "../../middleware/authenticate";
import * as ctrl from "./answer-sheets.controller";
import { config } from "../../config";

const router = Router();

/**
 * Use memory storage so we can inspect the buffer for magic-byte validation
 * before writing to disk. The service layer handles final storage.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: (config.upload.maxSizeMb + 1) * 1024 * 1024, // +1 MB headroom; service enforces exact limit
    files: 1,
  },
});

// All answer-sheet routes require authentication
router.use(authenticate);

// Upload
router.post("/upload", upload.single("answerSheet"), ctrl.uploadAnswerSheet);

// List (students see own; teachers/admins see all)
router.get("/", ctrl.listAnswerSheets);

// Single sheet
router.get("/:id", ctrl.getAnswerSheet);

// Status poll
router.get("/:id/status", ctrl.getAnswerSheetStatus);

// Serve raw file (for authorized teachers/admins to view)
router.get("/:id/file", ctrl.serveFile);

// Delete
router.delete("/:id", ctrl.deleteAnswerSheet);

export { router as answerSheetsRouter };
