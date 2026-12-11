import { z } from "zod";

export const ResearchFiltersSchema = z.object({
  from:     z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  to:       z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).optional(),
  examId:   z.string().uuid().optional(),
});

export const GroundTruthBodySchema = z.object({
  answerSheetPageId: z.string().uuid(),
  transcribedText:   z.string().min(1).max(50000),
  language:          z.enum(["ENGLISH", "TAMIL", "SINHALA"]).default("ENGLISH"),
  notes:             z.string().max(2000).optional(),
});

export const GroundTruthListQuerySchema = z.object({
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
  language: z.enum(["ENGLISH", "TAMIL", "SINHALA"]).optional(),
});

export type ResearchFilters      = z.infer<typeof ResearchFiltersSchema>;
export type GroundTruthBody      = z.infer<typeof GroundTruthBodySchema>;
export type GroundTruthListQuery = z.infer<typeof GroundTruthListQuerySchema>;
