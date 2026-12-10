/**
 * Research Controller — Phase 9
 */
import { Request, Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import {
  ResearchFiltersSchema,
  GroundTruthBodySchema,
  GroundTruthListQuerySchema,
} from "./research.validators";
import {
  getDashboardSummary,
  getOcrMetrics,
  getEvaluationMetrics,
  getProcessingPerformance,
  addGroundTruth,
  listGroundTruth,
  exportEvaluationCsv,
  exportOcrCsv,
} from "./research.service";

type U = { id: string; role: Role };
const user = (req: Request): U => (req as Request & { user: U }).user;

/** GET /api/research/summary */
export async function summaryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { role } = user(req);
    const data = await getDashboardSummary(role, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/research/ocr-metrics */
export async function ocrMetricsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { role } = user(req);
    const data = await getOcrMetrics(role, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/research/evaluation-metrics */
export async function evalMetricsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { role } = user(req);
    const data = await getEvaluationMetrics(role, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/research/processing-performance */
export async function perfHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { role } = user(req);
    const data = await getProcessingPerformance(role, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /api/research/ground-truth */
export async function addGroundTruthHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = GroundTruthBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid body.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { id, role } = user(req);
    const data = await addGroundTruth(
      parsed.data.answerSheetPageId,
      parsed.data.transcribedText,
      parsed.data.language,
      parsed.data.notes,
      id,
      role
    );
    res.status(201).json({ success: true, message: "Ground truth saved.", data });
  } catch (err) { next(err); }
}

/** GET /api/research/ground-truth */
export async function listGroundTruthHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = GroundTruthListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query.", errors: parsed.error.flatten().fieldErrors });
      return;
    }
    const { role } = user(req);
    const data = await listGroundTruth(role, parsed.data);
    res.status(200).json({ success: true, data });
  } catch (err) { next(err); }
}

/** GET /api/research/export/evaluation.csv */
export async function exportEvalCsvHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query." });
      return;
    }
    const { role } = user(req);
    const csv = await exportEvaluationCsv(role, parsed.data);
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=\"evaluation-metrics.csv\"");
    res.status(200).send(csv);
  } catch (err) { next(err); }
}

/** GET /api/research/export/ocr.csv */
export async function exportOcrCsvHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = ResearchFiltersSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid query." });
      return;
    }
    const { role } = user(req);
    const csv = await exportOcrCsv(role, parsed.data);
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=\"ocr-metrics.csv\"");
    res.status(200).send(csv);
  } catch (err) { next(err); }
}
