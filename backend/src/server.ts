import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { config } from "./config";
import { logger } from "./utils/logger";
import { apiRateLimiter } from "./middleware/rateLimiter";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { authRouter } from "./modules/auth/auth.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { subjectsRouter } from "./modules/subjects/subjects.routes";
import { examsRouter } from "./modules/exams/exams.routes";
import { questionsRouter } from "./modules/questions/questions.routes";
import { markingSchemesRouter } from "./modules/marking-schemes/marking-schemes.routes";
import { answerSheetsRouter } from "./modules/answer-sheets/answer-sheets.routes";
import { ocrRouter } from "./modules/ocr/ocr.routes";
import { internalRouter } from "./modules/internal/internal.routes";
import { evaluationRouter } from "./modules/evaluation/evaluation.routes";
import { reviewsRouter, sheetReviewRouter } from "./modules/reviews/reviews.routes";
import { resultsRouter, studentResultsRouter } from "./modules/results/results.routes";
import { researchRouter } from "./modules/research/research.routes";
import { prisma } from "./config/database";
import { ensureUploadDir } from "./utils/storageService";

const app = express();

// ─── Security middleware ──────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin: config.cors.origins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ─── Body parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ─── Global rate limiting ─────────────────────────────────────────────────────
app.use("/api", apiRateLimiter);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "evaluator-backend",
  });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);

// Phase 3
app.use("/api/subjects", subjectsRouter);
app.use("/api/exams", examsRouter);
app.use("/api/exams/:examId/questions", questionsRouter);
app.use("/api/questions/:questionId/marking-scheme", markingSchemesRouter);

// Phase 4
app.use("/api/answer-sheets", answerSheetsRouter);

// Phase 5
app.use("/api/answer-sheets/:id/ocr", ocrRouter);
app.use("/api/internal", internalRouter);

// Phase 6
app.use("/api/answer-sheets/:id/evaluation", evaluationRouter);

// Phase 7
app.use("/api/reviews", reviewsRouter);
app.use("/api/answer-sheets/:sheetId/review", sheetReviewRouter);
// Phase 8
app.use("/api/results", resultsRouter);
app.use("/api/student/results", studentResultsRouter);
// Phase 9
app.use("/api/research", researchRouter);

// ─── 404 and error handling ───────────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

// ─── Start server (only when run directly, not imported by tests) ─────────────
async function bootstrap() {
  try {
    ensureUploadDir();
    await prisma.$connect();
    logger.info("Connected to PostgreSQL.");

    app.listen(config.port, () => {
      logger.info(
        `🚀  Backend running on http://localhost:${config.port} [${config.nodeEnv}]`
      );
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

if (require.main === module) {
  bootstrap();
}

export { app };
