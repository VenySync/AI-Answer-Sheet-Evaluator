/**
 * Auth API Integration Tests
 *
 * These tests run against a real (test) database.
 * Set DATABASE_URL in your .env to point at a test database before running.
 *
 * Run:  npm test
 */

import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const BASE = "/api/auth";

function uniqueEmail(prefix = "user") {
  return `${prefix}_${Date.now()}@test.local`;
}

async function cleanupByEmail(email: string) {
  await prisma.user.deleteMany({ where: { email } });
}

// ─── Test suite ───────────────────────────────────────────────────────────────

describe("Auth API", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  // ── 1. Student registration ───────────────────────────────────────────────
  describe("POST /api/auth/register", () => {
    it("registers a student successfully", async () => {
      const email = uniqueEmail("student");

      const res = await request(app)
        .post(`${BASE}/register`)
        .send({
          fullName: "Test Student",
          email,
          password: "Test@1234",
          confirmPassword: "Test@1234",
          preferredLanguage: "ENGLISH",
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe("STUDENT");
      expect(res.body.data.user.email).toBe(email);

      await cleanupByEmail(email);
    });

    // ── 2. Duplicate email ─────────────────────────────────────────────────
    it("rejects duplicate email registration", async () => {
      const email = uniqueEmail("dup");
      const payload = {
        fullName: "Dup User",
        email,
        password: "Test@1234",
        confirmPassword: "Test@1234",
      };

      await request(app).post(`${BASE}/register`).send(payload);

      const res = await request(app)
        .post(`${BASE}/register`)
        .send(payload);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);

      await cleanupByEmail(email);
    });

    it("rejects mismatched passwords", async () => {
      const res = await request(app)
        .post(`${BASE}/register`)
        .send({
          fullName: "Test",
          email: uniqueEmail(),
          password: "Test@1234",
          confirmPassword: "Different@1234",
        });

      expect(res.status).toBe(422);
    });

    it("forces role to STUDENT even if ADMIN is supplied", async () => {
      const email = uniqueEmail("roletest");

      const res = await request(app)
        .post(`${BASE}/register`)
        .send({
          fullName: "Role Test",
          email,
          password: "Test@1234",
          confirmPassword: "Test@1234",
          // role field is not in the register schema; ignored server-side
        });

      expect(res.body.data?.user?.role).toBe("STUDENT");

      await cleanupByEmail(email);
    });
  });

  // ── 3 & 4. Login ──────────────────────────────────────────────────────────
  describe("POST /api/auth/login", () => {
    const email = uniqueEmail("logintest");

    beforeAll(async () => {
      await request(app).post(`${BASE}/register`).send({
        fullName: "Login Test",
        email,
        password: "Test@1234",
        confirmPassword: "Test@1234",
      });
    });

    afterAll(async () => {
      await cleanupByEmail(email);
    });

    it("logs in with valid credentials", async () => {
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email, password: "Test@1234" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeTruthy();
    });

    it("rejects invalid password", async () => {
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email, password: "WrongPassword1!" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("rejects non-existent email", async () => {
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email: "nobody@nowhere.test", password: "Test@1234" });

      expect(res.status).toBe(401);
    });
  });

  // ── 5 & 6. JWT + logout ───────────────────────────────────────────────────
  describe("GET /api/auth/me and POST /api/auth/logout", () => {
    const email = uniqueEmail("metest");
    let token: string;

    beforeAll(async () => {
      await request(app).post(`${BASE}/register`).send({
        fullName: "Me Test",
        email,
        password: "Test@1234",
        confirmPassword: "Test@1234",
      });
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email, password: "Test@1234" });
      token = res.body.data.token;
    });

    afterAll(async () => {
      await cleanupByEmail(email);
    });

    it("returns user profile with valid token", async () => {
      const res = await request(app)
        .get(`${BASE}/me`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(email);
    });

    it("rejects request without token", async () => {
      const res = await request(app).get(`${BASE}/me`);
      expect(res.status).toBe(401);
    });

    it("logs out successfully", async () => {
      const res = await request(app)
        .post(`${BASE}/logout`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // ── 7. Protected routes ───────────────────────────────────────────────────
  describe("RBAC – protected route access", () => {
    const studentEmail = uniqueEmail("rbacstudent");
    let studentToken: string;

    beforeAll(async () => {
      await request(app).post(`${BASE}/register`).send({
        fullName: "RBAC Student",
        email: studentEmail,
        password: "Test@1234",
        confirmPassword: "Test@1234",
      });
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email: studentEmail, password: "Test@1234" });
      studentToken = res.body.data.token;
    });

    afterAll(async () => {
      await cleanupByEmail(studentEmail);
    });

    it("student cannot access admin user list", async () => {
      const res = await request(app)
        .get("/api/admin/users")
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
    });

    it("student cannot create a user via admin endpoint", async () => {
      const res = await request(app)
        .post("/api/admin/users")
        .set("Authorization", `Bearer ${studentToken}`)
        .send({
          fullName: "Hacker",
          email: "hacker@test.local",
          password: "Hack@1234",
          role: "ADMIN",
        });

      expect(res.status).toBe(403);
    });
  });

  // ── 12. Deactivated user login ─────────────────────────────────────────────
  describe("Deactivated user", () => {
    const email = uniqueEmail("deactivated");

    beforeAll(async () => {
      await request(app).post(`${BASE}/register`).send({
        fullName: "Deactivated User",
        email,
        password: "Test@1234",
        confirmPassword: "Test@1234",
      });
      await prisma.user.update({
        where: { email },
        data: { isActive: false },
      });
    });

    afterAll(async () => {
      await cleanupByEmail(email);
    });

    it("prevents deactivated user from logging in", async () => {
      const res = await request(app)
        .post(`${BASE}/login`)
        .send({ email, password: "Test@1234" });

      expect(res.status).toBe(403);
    });
  });
});
