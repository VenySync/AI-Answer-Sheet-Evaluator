/**
 * Research API Integration Tests — Phase 9
 *
 * Tests:
 *   GET  /api/research/summary
 *   GET  /api/research/ocr-metrics
 *   GET  /api/research/evaluation-metrics
 *   GET  /api/research/processing-performance
 *   POST /api/research/ground-truth
 *   GET  /api/research/ground-truth
 *   GET  /api/research/export/evaluation.csv
 *   GET  /api/research/export/ocr.csv
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";
import { config } from "../../../config";

jest.mock("../../../utils/aiServiceClient", () => ({
  dispatchOcrJob: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../../modules/evaluation/evaluation.service", () => {
  const original = jest.requireActual("../../../modules/evaluation/evaluation.service");
  return { ...original, dispatchEvaluationJob: jest.fn().mockResolvedValue(undefined) };
});

const BASE_AUTH     = "/api/auth";
const BASE_ADMIN    = "/api/admin";
const BASE          = "/api/research";
const SECRET = config.internalApiSecret;

function uniqueEmail(prefix = "rs9") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}
async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app).post(`${BASE_AUTH}/login`).send({ email, password });
  if (!res.body.data?.token) throw new Error(`Login failed for ${email}`);
  return res.body.data.token as string;
}

describe("Research API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  let researcherEmail: string; let researcherToken: string; let researcherId: string;
  let teacherEmail: string; let teacherToken: string;
  let studentEmail: string; let studentToken: string;

  let pageId: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);

    // Researcher
    researcherEmail = uniqueEmail("rs9_res");
    const rRes = await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Phase9 Researcher", email: researcherEmail, password: "Test@1234", role: "RESEARCHER", preferredLanguage: "ENGLISH" });
    researcherId = rRes.body.data.user.id;
    researcherToken = await loginAs(researcherEmail, "Test@1234");

    // Teacher
    teacherEmail = uniqueEmail("rs9_teach");
    await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Phase9 Teacher", email: teacherEmail, password: "Test@1234", role: "TEACHER", preferredLanguage: "ENGLISH" });
    teacherToken = await loginAs(teacherEmail, "Test@1234");

    // Student
    studentEmail = uniqueEmail("rs9_stu");
    await request(app).post(`${BASE_ADMIN}/users`).set("Authorization", `Bearer ${adminToken}`)
      .send({ fullName: "Phase9 Student", email: studentEmail, password: "Test@1234", role: "STUDENT", preferredLanguage: "ENGLISH" });
    studentToken = await loginAs(studentEmail, "Test@1234");

    // Create a page for ground truth tests
    // Reuse any existing page, or create a minimal one
    const existingPage = await prisma.answerSheetPage.findFirst();
    if (existingPage) {
      pageId = existingPage.id;
    } else {
      // Create minimal data to get a page
      const sheet = await prisma.answerSheet.findFirst({ include: { pages: true } });
      if (sheet?.pages[0]) {
        pageId = sheet.pages[0].id;
      } else {
        pageId = ""; // will skip ground-truth tests
      }
    }
  });

  afterAll(async () => {
    if (pageId) {
      await prisma.groundTruthTranscript.deleteMany({ where: { answerSheetPageId: pageId } });
    }
    await prisma.user.deleteMany({ where: { email: { in: [researcherEmail, teacherEmail, studentEmail] } } });
  });

  // ─── Access control ────────────────────────────────────────────────────────

  it("rejects unauthenticated request", async () => {
    const res = await request(app).get(`${BASE}/summary`);
    expect(res.status).toBe(401);
  });

  it("rejects STUDENT role", async () => {
    const res = await request(app).get(`${BASE}/summary`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });

  it("rejects TEACHER role", async () => {
    const res = await request(app).get(`${BASE}/summary`).set("Authorization", `Bearer ${teacherToken}`);
    expect(res.status).toBe(403);
  });

  it("allows RESEARCHER role", async () => {
    const res = await request(app).get(`${BASE}/summary`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
  });

  it("allows ADMIN role", async () => {
    const res = await request(app).get(`${BASE}/summary`).set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });

  // ─── Summary endpoint ──────────────────────────────────────────────────────

  it("returns summary with expected shape", async () => {
    const res = await request(app).get(`${BASE}/summary`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toHaveProperty("sheets");
    expect(data).toHaveProperty("pages");
    expect(data).toHaveProperty("evaluation");
    expect(data).toHaveProperty("review");
    expect(data).toHaveProperty("publication");
    expect(data).toHaveProperty("groundTruth");
    expect(data).toHaveProperty("languageDistribution");
    expect(Array.isArray(data.languageDistribution)).toBe(true);
    expect(data.groundTruth).toHaveProperty("note");
  });

  it("accepts date range filter", async () => {
    const res = await request(app)
      .get(`${BASE}/summary?from=2020-01-01&to=2030-12-31`)
      .set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
  });

  it("accepts language filter", async () => {
    const res = await request(app)
      .get(`${BASE}/summary?language=ENGLISH`)
      .set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
  });

  // ─── OCR metrics ───────────────────────────────────────────────────────────

  it("returns OCR metrics shape", async () => {
    const res = await request(app).get(`${BASE}/ocr-metrics`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toHaveProperty("groundTruthSampleCount");
    expect(data).toHaveProperty("cerWerMetrics");
    expect(data).toHaveProperty("cerWerNote");
    expect(data).toHaveProperty("engineStats");
    expect(data).toHaveProperty("processingTimes");
    expect(Array.isArray(data.cerWerMetrics)).toBe(true);
  });

  it("reports no CER/WER when no ground truth exists", async () => {
    // Clean slate — delete any test GT first
    if (pageId) await prisma.groundTruthTranscript.deleteMany({ where: { answerSheetPageId: pageId } });

    const res = await request(app).get(`${BASE}/ocr-metrics`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    // cerWerNote should warn about missing ground truth
    expect(data.cerWerNote).toMatch(/ground.truth|no.*ground/i);
  });

  // ─── Evaluation metrics ────────────────────────────────────────────────────

  it("returns evaluation metrics shape", async () => {
    const res = await request(app).get(`${BASE}/evaluation-metrics`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toHaveProperty("overall");
    expect(data).toHaveProperty("byLanguage");
    expect(data).toHaveProperty("disclaimer");
    expect(data.disclaimer).toMatch(/provisional|AI/i);
    // overall should have sampleCount
    expect(data.overall).toHaveProperty("sampleCount");
    expect(typeof data.overall.sampleCount).toBe("number");
  });

  it("MAE and RMSE are null when no approved reviews exist for filter", async () => {
    // Filter to a future date where no data exists
    const res = await request(app)
      .get(`${BASE}/evaluation-metrics?from=2099-01-01`)
      .set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.overall.mae).toBeNull();
    expect(res.body.data.overall.rmse).toBeNull();
  });

  // ─── Processing performance ────────────────────────────────────────────────

  it("returns processing performance shape", async () => {
    const res = await request(app).get(`${BASE}/processing-performance`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toHaveProperty("ocr");
    expect(data).toHaveProperty("evaluation");
    expect(data).toHaveProperty("failures");
    expect(data.failures).toHaveProperty("ocrFailures");
    expect(data.failures).toHaveProperty("evaluationFailures");
  });

  // ─── Ground truth CRUD ─────────────────────────────────────────────────────

  it("researcher can add ground truth", async () => {
    if (!pageId) return; // skip if no page available

    const res = await request(app).post(`${BASE}/ground-truth`)
      .set("Authorization", `Bearer ${researcherToken}`)
      .send({
        answerSheetPageId: pageId,
        transcribedText: "The process of photosynthesis converts light energy.",
        language: "ENGLISH",
        notes: "Manually verified by researcher.",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.transcribedText).toBe("The process of photosynthesis converts light energy.");
    expect(res.body.data.language).toBe("ENGLISH");
  });

  it("adding ground truth is idempotent (upsert)", async () => {
    if (!pageId) return;

    const res = await request(app).post(`${BASE}/ground-truth`)
      .set("Authorization", `Bearer ${researcherToken}`)
      .send({
        answerSheetPageId: pageId,
        transcribedText: "Updated verified transcription.",
        language: "ENGLISH",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.transcribedText).toBe("Updated verified transcription.");
  });

  it("student cannot add ground truth", async () => {
    const res = await request(app).post(`${BASE}/ground-truth`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ answerSheetPageId: pageId, transcribedText: "text", language: "ENGLISH" });
    expect(res.status).toBe(403);
  });

  it("researcher can list ground truth entries", async () => {
    const res = await request(app).get(`${BASE}/ground-truth`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty("items");
    expect(res.body.data).toHaveProperty("total");
    expect(Array.isArray(res.body.data.items)).toBe(true);
  });

  it("CER/WER is computed after ground truth is added", async () => {
    if (!pageId) return;

    // Ensure there's an OcrResult for this page
    const page = await prisma.answerSheetPage.findUnique({
      where: { id: pageId },
      include: { ocrResults: true },
    });
    if (!page || page.ocrResults.length === 0) return; // skip if no OCR result

    const res = await request(app).get(`${BASE}/ocr-metrics`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    // groundTruthSampleCount should now be >= 1
    expect(data.groundTruthSampleCount).toBeGreaterThanOrEqual(1);
  });

  // ─── CSV export ────────────────────────────────────────────────────────────

  it("evaluation CSV export returns text/csv", async () => {
    const res = await request(app).get(`${BASE}/export/evaluation.csv`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.text).toContain("language");
    expect(res.text).toContain("sampleCount");
  });

  it("OCR CSV export returns text/csv", async () => {
    const res = await request(app).get(`${BASE}/export/ocr.csv`).set("Authorization", `Bearer ${researcherToken}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.text).toContain("language");
  });

  it("CSV export does not contain student email or name", async () => {
    const res = await request(app).get(`${BASE}/export/evaluation.csv`).set("Authorization", `Bearer ${researcherToken}`);
    // CSV must not contain any @-sign (email) or known student names
    expect(res.text).not.toMatch(/Phase9 Student/);
    expect(res.text).not.toMatch(/@test\.local/);
  });

  it("student cannot access CSV export", async () => {
    const res = await request(app).get(`${BASE}/export/evaluation.csv`).set("Authorization", `Bearer ${studentToken}`);
    expect(res.status).toBe(403);
  });
});
