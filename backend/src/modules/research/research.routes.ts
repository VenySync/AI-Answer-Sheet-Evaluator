/**
 * Research Routes — Phase 9
 * All endpoints require RESEARCHER or ADMIN role.
 */
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import {
  summaryHandler,
  ocrMetricsHandler,
  evalMetricsHandler,
  perfHandler,
  addGroundTruthHandler,
  listGroundTruthHandler,
  exportEvalCsvHandler,
  exportOcrCsvHandler,
} from "./research.controller";

export const researchRouter = Router();

researchRouter.use(authenticate, authorize("RESEARCHER", "ADMIN"));

researchRouter.get("/summary",                summaryHandler);
researchRouter.get("/ocr-metrics",            ocrMetricsHandler);
researchRouter.get("/evaluation-metrics",     evalMetricsHandler);
researchRouter.get("/processing-performance", perfHandler);

researchRouter.get("/ground-truth",           listGroundTruthHandler);
researchRouter.post("/ground-truth",          addGroundTruthHandler);

researchRouter.get("/export/evaluation.csv",  exportEvalCsvHandler);
researchRouter.get("/export/ocr.csv",         exportOcrCsvHandler);
