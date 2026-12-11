/**
 * Research Metrics Utilities — Phase 9
 *
 * Implementations of CER, WER, MAE, RMSE.
 *
 * IMPORTANT — honesty constraints:
 *   - CER/WER require verified ground-truth transcriptions.
 *     Return null when no ground truth is available, NEVER zero.
 *   - MAE/RMSE require paired (aiMark, teacherMark) records.
 *     Return null for empty datasets.
 *   - All returned values carry the sample count so callers can
 *     display "calculated from N samples" in the UI.
 */

// ─── CER / WER ───────────────────────────────────────────────────────────────

/**
 * Wagner-Fischer dynamic-programming edit distance (Levenshtein).
 * Works on arrays of tokens (characters or words).
 */
function editDistance(a: string[], b: string[]): number {
  const m = a.length;
  const n = b.length;
  // Use flat Uint32Array for efficiency on large texts
  const dp = new Uint32Array((m + 1) * (n + 1));

  for (let i = 0; i <= m; i++) dp[i * (n + 1)] = i;
  for (let j = 0; j <= n; j++) dp[j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i * (n + 1) + j] =
        a[i - 1] === b[j - 1]
          ? dp[(i - 1) * (n + 1) + (j - 1)]
          : 1 + Math.min(
              dp[(i - 1) * (n + 1) + j],     // delete
              dp[i * (n + 1) + (j - 1)],     // insert
              dp[(i - 1) * (n + 1) + (j - 1)] // replace
            );
    }
  }
  return dp[m * (n + 1) + n];
}

/**
 * Character Error Rate = edit_distance(hyp_chars, ref_chars) / len(ref_chars)
 * Returns null if reference is empty (undefined metric).
 */
export function computeCER(
  hypothesis: string,
  reference: string
): number | null {
  if (reference.length === 0) return null;
  const dist = editDistance(Array.from(hypothesis), Array.from(reference));
  return dist / reference.length;
}

/**
 * Word Error Rate = edit_distance(hyp_words, ref_words) / len(ref_words)
 * Tokenises on whitespace. Returns null if reference has no words.
 */
export function computeWER(
  hypothesis: string,
  reference: string
): number | null {
  const refWords = reference.trim().split(/\s+/).filter(Boolean);
  if (refWords.length === 0) return null;
  const hypWords = hypothesis.trim().split(/\s+/).filter(Boolean);
  const dist = editDistance(hypWords, refWords);
  return dist / refWords.length;
}

export interface OcrMetricPair {
  hypothesis: string;   // OCR output
  reference: string;    // verified ground truth
  language: string;     // ENGLISH / TAMIL / SINHALA
  ocrEngine: string;
}

export interface AggregatedOcrMetrics {
  language: string;
  ocrEngine: string;
  sampleCount: number;
  avgCER: number | null;    // null means no ground truth available
  avgWER: number | null;
  minCER: number | null;
  maxCER: number | null;
}

/**
 * Aggregate CER/WER over a list of (hypothesis, reference) pairs.
 * Groups by language + ocrEngine.
 * Returns null for avg* when sampleCount === 0.
 */
export function aggregateOcrMetrics(
  pairs: OcrMetricPair[]
): AggregatedOcrMetrics[] {
  type Accumulator = {
    cers: number[];
    wers: number[];
    language: string;
    ocrEngine: string;
  };

  const groups = new Map<string, Accumulator>();

  for (const p of pairs) {
    const cer = computeCER(p.hypothesis, p.reference);
    const wer = computeWER(p.hypothesis, p.reference);
    if (cer === null) continue; // skip pairs with empty reference

    const key = `${p.language}::${p.ocrEngine}`;
    const acc = groups.get(key) ?? {
      cers: [],
      wers: [],
      language: p.language,
      ocrEngine: p.ocrEngine,
    };
    acc.cers.push(cer);
    if (wer !== null) acc.wers.push(wer);
    groups.set(key, acc);
  }

  return Array.from(groups.values()).map(({ cers, wers, language, ocrEngine }) => {
    const avg = (arr: number[]) =>
      arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : null;
    return {
      language,
      ocrEngine,
      sampleCount: cers.length,
      avgCER: avg(cers),
      avgWER: avg(wers),
      minCER: cers.length ? Math.min(...cers) : null,
      maxCER: cers.length ? Math.max(...cers) : null,
    };
  });
}

// ─── MAE / RMSE ───────────────────────────────────────────────────────────────

export interface ScorePair {
  aiMarks: number;
  teacherMarks: number;
  maxMarks: number;       // for normalised metrics
  language: string;
  questionId: string;
}

export interface AggregatedScoreMetrics {
  sampleCount: number;
  mae: number | null;           // Mean Absolute Error (raw marks)
  rmse: number | null;          // Root Mean Squared Error (raw marks)
  normalisedMae: number | null; // MAE / maxMarks (0–1 scale)
  meanAiMarks: number | null;
  meanTeacherMarks: number | null;
  teacherModificationRate: number | null; // fraction where teacher changed AI mark
}

/**
 * Compute MAE and RMSE from paired (aiMarks, teacherMarks) records.
 * Returns null values for empty inputs.
 */
export function aggregateScoreMetrics(pairs: ScorePair[]): AggregatedScoreMetrics {
  if (pairs.length === 0) {
    return {
      sampleCount: 0,
      mae: null, rmse: null, normalisedMae: null,
      meanAiMarks: null, meanTeacherMarks: null,
      teacherModificationRate: null,
    };
  }

  const diffs     = pairs.map((p) => Math.abs(p.aiMarks - p.teacherMarks));
  const squaredD  = pairs.map((p) => (p.aiMarks - p.teacherMarks) ** 2);
  const normDiffs = pairs.map((p) =>
    p.maxMarks > 0 ? Math.abs(p.aiMarks - p.teacherMarks) / p.maxMarks : 0
  );

  const mean = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;

  const modified = pairs.filter((p) => Math.abs(p.aiMarks - p.teacherMarks) > 0.01);

  return {
    sampleCount:              pairs.length,
    mae:                      mean(diffs),
    rmse:                     Math.sqrt(mean(squaredD)),
    normalisedMae:            mean(normDiffs),
    meanAiMarks:              mean(pairs.map((p) => p.aiMarks)),
    meanTeacherMarks:         mean(pairs.map((p) => p.teacherMarks)),
    teacherModificationRate:  modified.length / pairs.length,
  };
}

/**
 * Break down score metrics per language.
 */
export function aggregateScoreMetricsByLanguage(
  pairs: ScorePair[]
): Map<string, AggregatedScoreMetrics> {
  const byLang = new Map<string, ScorePair[]>();
  for (const p of pairs) {
    const list = byLang.get(p.language) ?? [];
    list.push(p);
    byLang.set(p.language, list);
  }
  const result = new Map<string, AggregatedScoreMetrics>();
  for (const [lang, langPairs] of byLang.entries()) {
    result.set(lang, aggregateScoreMetrics(langPairs));
  }
  return result;
}

// ─── Processing time stats ────────────────────────────────────────────────────

export interface ProcessingTimeSample {
  processingTimeMs: number;
  language: string;
  engine: string;
}

export interface ProcessingTimeStats {
  sampleCount: number;
  avgMs: number | null;
  medianMs: number | null;
  p95Ms: number | null;
  minMs: number | null;
  maxMs: number | null;
}

export function aggregateProcessingTimes(
  samples: ProcessingTimeSample[]
): ProcessingTimeStats {
  if (samples.length === 0) {
    return { sampleCount: 0, avgMs: null, medianMs: null, p95Ms: null, minMs: null, maxMs: null };
  }
  const times = samples.map((s) => s.processingTimeMs).sort((a, b) => a - b);
  const avg = times.reduce((s, v) => s + v, 0) / times.length;
  const median = times[Math.floor(times.length / 2)];
  const p95 = times[Math.floor(times.length * 0.95)];

  return {
    sampleCount: times.length,
    avgMs:    avg,
    medianMs: median,
    p95Ms:    p95,
    minMs:    times[0],
    maxMs:    times[times.length - 1],
  };
}

// ─── CSV export (privacy-safe) ────────────────────────────────────────────────

/**
 * Convert an array of plain objects to CSV.
 * Uses only the specified columns — never includes student name/email.
 */
export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const escape = (v: unknown): string => {
    const s = v === null || v === undefined ? "" : String(v);
    // RFC 4180: wrap in quotes if contains comma, quote, or newline
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const header = columns.join(",");
  const lines = rows.map((row) => columns.map((c) => escape(row[c])).join(","));
  return [header, ...lines].join("\r\n");
}
