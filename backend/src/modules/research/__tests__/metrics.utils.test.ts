/**
 * Metrics Utils Unit Tests — Phase 9
 *
 * Tests CER, WER, MAE, RMSE, processing time stats, and CSV export.
 * No database or network required.
 */
import {
  computeCER,
  computeWER,
  aggregateOcrMetrics,
  aggregateScoreMetrics,
  aggregateScoreMetricsByLanguage,
  aggregateProcessingTimes,
  toCsv,
  OcrMetricPair,
  ScorePair,
} from "../metrics.utils";

// ─── CER ─────────────────────────────────────────────────────────────────────

describe("computeCER", () => {
  it("returns 0 for identical strings", () => {
    expect(computeCER("hello", "hello")).toBeCloseTo(0);
  });

  it("returns 1.0 for completely different same-length strings", () => {
    // 5 substitutions / 5 reference chars
    const cer = computeCER("abcde", "vwxyz");
    expect(cer).toBeCloseTo(1.0);
  });

  it("returns null when reference is empty", () => {
    expect(computeCER("some text", "")).toBeNull();
  });

  it("handles hypothesis longer than reference (insertions)", () => {
    // "hello world" vs "hello" — 6 insertions / 5 ref chars = 1.2
    const cer = computeCER("hello world", "hello");
    expect(cer).toBeGreaterThan(0);
  });

  it("handles single character edit", () => {
    const cer = computeCER("helo", "hello"); // 1 deletion / 5 chars
    expect(cer).toBeCloseTo(0.2);
  });

  it("handles Tamil characters correctly", () => {
    // Both are non-empty strings — CER should be a valid number
    const cer = computeCER("வணக்கம்", "வணக்கம்");
    expect(cer).toBeCloseTo(0);
  });

  it("handles Sinhala characters correctly", () => {
    const cer = computeCER("ආයුබෝවන්", "ආයුබෝවන්");
    expect(cer).toBeCloseTo(0);
  });

  it("is non-negative", () => {
    const cer = computeCER("abc", "xyz");
    expect(cer).toBeGreaterThanOrEqual(0);
  });
});

// ─── WER ─────────────────────────────────────────────────────────────────────

describe("computeWER", () => {
  it("returns 0 for identical sentences", () => {
    expect(computeWER("the cat sat", "the cat sat")).toBeCloseTo(0);
  });

  it("returns 1.0 for one-word substitution in one-word reference", () => {
    expect(computeWER("dog", "cat")).toBeCloseTo(1.0);
  });

  it("returns null when reference has no words", () => {
    expect(computeWER("something", "")).toBeNull();
    expect(computeWER("something", "   ")).toBeNull();
  });

  it("handles insertion", () => {
    const wer = computeWER("the big cat sat", "the cat sat");
    // 1 insertion / 3 ref words ≈ 0.333
    expect(wer).toBeCloseTo(1 / 3, 2);
  });

  it("handles deletion", () => {
    const wer = computeWER("cat sat", "the cat sat");
    // 1 deletion / 3 ref words ≈ 0.333
    expect(wer).toBeCloseTo(1 / 3, 2);
  });

  it("is non-negative", () => {
    const wer = computeWER("abc def", "xyz");
    expect(wer).toBeGreaterThanOrEqual(0);
  });
});

// ─── Aggregate OCR Metrics ────────────────────────────────────────────────────

describe("aggregateOcrMetrics", () => {
  const pairs: OcrMetricPair[] = [
    { hypothesis: "hello world", reference: "hello world", language: "ENGLISH", ocrEngine: "PADDLEOCR" },
    { hypothesis: "helo world",  reference: "hello world", language: "ENGLISH", ocrEngine: "PADDLEOCR" },
    { hypothesis: "வணக்கம்",    reference: "வணக்கம்",    language: "TAMIL",   ocrEngine: "TESSERACT" },
  ];

  it("groups by language and engine", () => {
    const result = aggregateOcrMetrics(pairs);
    expect(result.length).toBe(2); // ENGLISH+PADDLEOCR and TAMIL+TESSERACT
  });

  it("computes avgCER for English pair", () => {
    const result = aggregateOcrMetrics(pairs);
    const eng = result.find((r) => r.language === "ENGLISH");
    expect(eng).toBeDefined();
    expect(eng!.avgCER).not.toBeNull();
    expect(eng!.avgCER).toBeGreaterThanOrEqual(0);
    expect(eng!.sampleCount).toBe(2);
  });

  it("returns 0 avgCER for identical pair", () => {
    const result = aggregateOcrMetrics([
      { hypothesis: "exact", reference: "exact", language: "ENGLISH", ocrEngine: "PADDLEOCR" },
    ]);
    expect(result[0].avgCER).toBeCloseTo(0);
  });

  it("returns empty array for empty input", () => {
    expect(aggregateOcrMetrics([])).toEqual([]);
  });

  it("skips pairs with empty reference", () => {
    const result = aggregateOcrMetrics([
      { hypothesis: "text", reference: "", language: "ENGLISH", ocrEngine: "PADDLEOCR" },
    ]);
    expect(result).toEqual([]);
  });
});

// ─── MAE / RMSE ──────────────────────────────────────────────────────────────

describe("aggregateScoreMetrics", () => {
  it("returns null values for empty input", () => {
    const result = aggregateScoreMetrics([]);
    expect(result.sampleCount).toBe(0);
    expect(result.mae).toBeNull();
    expect(result.rmse).toBeNull();
  });

  it("returns 0 MAE for identical marks", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 8, teacherMarks: 8, maxMarks: 10, language: "ENGLISH", questionId: "q1" },
      { aiMarks: 5, teacherMarks: 5, maxMarks: 10, language: "ENGLISH", questionId: "q2" },
    ];
    const result = aggregateScoreMetrics(pairs);
    expect(result.mae).toBeCloseTo(0);
    expect(result.rmse).toBeCloseTo(0);
    expect(result.teacherModificationRate).toBeCloseTo(0);
  });

  it("computes correct MAE", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 8, teacherMarks: 10, maxMarks: 10, language: "ENGLISH", questionId: "q1" },
      { aiMarks: 6, teacherMarks: 8,  maxMarks: 10, language: "ENGLISH", questionId: "q2" },
    ];
    // MAE = (|8-10| + |6-8|) / 2 = (2+2)/2 = 2
    const result = aggregateScoreMetrics(pairs);
    expect(result.mae).toBeCloseTo(2);
  });

  it("computes correct RMSE", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 7, teacherMarks: 10, maxMarks: 10, language: "ENGLISH", questionId: "q1" },
      { aiMarks: 10, teacherMarks: 10, maxMarks: 10, language: "ENGLISH", questionId: "q2" },
    ];
    // RMSE = sqrt((9 + 0) / 2) = sqrt(4.5) ≈ 2.121
    const result = aggregateScoreMetrics(pairs);
    expect(result.rmse).toBeCloseTo(Math.sqrt(4.5), 3);
  });

  it("computes teacher modification rate", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 8,  teacherMarks: 10, maxMarks: 10, language: "ENGLISH", questionId: "q1" },
      { aiMarks: 5,  teacherMarks: 5,  maxMarks: 10, language: "ENGLISH", questionId: "q2" },
      { aiMarks: 7,  teacherMarks: 9,  maxMarks: 10, language: "ENGLISH", questionId: "q3" },
    ];
    const result = aggregateScoreMetrics(pairs);
    // 2 out of 3 were modified
    expect(result.teacherModificationRate).toBeCloseTo(2 / 3, 3);
  });

  it("computes normalised MAE correctly", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 5, teacherMarks: 10, maxMarks: 10, language: "ENGLISH", questionId: "q1" },
    ];
    // normalisedMAE = 5/10 = 0.5
    const result = aggregateScoreMetrics(pairs);
    expect(result.normalisedMae).toBeCloseTo(0.5);
  });
});

// ─── Score metrics by language ────────────────────────────────────────────────

describe("aggregateScoreMetricsByLanguage", () => {
  it("groups correctly by language", () => {
    const pairs: ScorePair[] = [
      { aiMarks: 8, teacherMarks: 9,  maxMarks: 10, language: "ENGLISH", questionId: "q1" },
      { aiMarks: 6, teacherMarks: 7,  maxMarks: 10, language: "TAMIL",   questionId: "q2" },
      { aiMarks: 7, teacherMarks: 8,  maxMarks: 10, language: "ENGLISH", questionId: "q3" },
    ];
    const result = aggregateScoreMetricsByLanguage(pairs);
    expect(result.size).toBe(2);
    expect(result.get("ENGLISH")!.sampleCount).toBe(2);
    expect(result.get("TAMIL")!.sampleCount).toBe(1);
  });
});

// ─── Processing time stats ────────────────────────────────────────────────────

describe("aggregateProcessingTimes", () => {
  it("returns null values for empty input", () => {
    const r = aggregateProcessingTimes([]);
    expect(r.avgMs).toBeNull();
    expect(r.medianMs).toBeNull();
  });

  it("computes stats correctly", () => {
    const samples = [100, 200, 300, 400, 500].map((ms) => ({
      processingTimeMs: ms, language: "ENGLISH", engine: "PADDLEOCR",
    }));
    const r = aggregateProcessingTimes(samples);
    expect(r.avgMs).toBeCloseTo(300);
    expect(r.medianMs).toBe(300);
    expect(r.minMs).toBe(100);
    expect(r.maxMs).toBe(500);
    expect(r.sampleCount).toBe(5);
  });

  it("computes p95 correctly", () => {
    const samples = Array.from({ length: 100 }, (_, i) => ({
      processingTimeMs: i + 1, language: "ENGLISH", engine: "PADDLEOCR",
    }));
    const r = aggregateProcessingTimes(samples);
    // p95 index = floor(100 * 0.95) = 95 → value 96
    expect(r.p95Ms).toBe(96);
  });
});

// ─── CSV export ───────────────────────────────────────────────────────────────

describe("toCsv", () => {
  it("produces valid CSV with header", () => {
    const rows = [
      { language: "ENGLISH", sampleCount: 10, mae: "2.3456" },
      { language: "TAMIL",   sampleCount: 5,  mae: "3.1" },
    ];
    const csv = toCsv(rows, ["language", "sampleCount", "mae"]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("language,sampleCount,mae");
    expect(lines[1]).toBe("ENGLISH,10,2.3456");
    expect(lines[2]).toBe("TAMIL,5,3.1");
  });

  it("escapes values containing commas", () => {
    const rows = [{ name: "Smith, John", value: "5" }];
    const csv = toCsv(rows, ["name", "value"]);
    expect(csv).toContain('"Smith, John"');
  });

  it("escapes values containing double quotes", () => {
    const rows = [{ name: 'He said "hello"', value: "1" }];
    const csv = toCsv(rows, ["name", "value"]);
    expect(csv).toContain('"He said ""hello"""');
  });

  it("handles null and undefined as empty strings", () => {
    const rows = [{ language: "ENGLISH", mae: null, wer: undefined }];
    const csv = toCsv(rows, ["language", "mae", "wer"]);
    expect(csv.split("\r\n")[1]).toBe("ENGLISH,,");
  });

  it("produces empty CSV for no rows", () => {
    const csv = toCsv([], ["language", "mae"]);
    // Only the header line
    expect(csv.trim()).toBe("language,mae");
  });
});
