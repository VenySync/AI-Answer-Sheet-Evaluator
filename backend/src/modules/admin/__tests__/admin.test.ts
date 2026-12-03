/**
 * Admin API Integration Tests
 *
 * Covers: list users, get user, create user, update user,
 *         change role, change status, delete user, RBAC enforcement.
 *
 * Run:  npm test
 */
import request from "supertest";
import { app } from "../../../server";
import { prisma } from "../../../config/database";

const BASE_AUTH = "/api/auth";
const BASE_ADMIN = "/api/admin";

// ─── Helpers ─────────────────────────────────────────────────────────────────
function uniqueEmail(prefix = "admin_test") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}@test.local`;
}

async function cleanupByEmail(email: string) {
  await prisma.user.deleteMany({ where: { email } });
}

/** Log in and return a JWT token */
async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post(`${BASE_AUTH}/login`)
    .send({ email, password });
  if (!res.body.data?.token) {
    throw new Error(`Login failed for ${email}: ${JSON.stringify(res.body)}`);
  }
  return res.body.data.token as string;
}

// ─── Test suite ───────────────────────────────────────────────────────────────
describe("Admin API", () => {
  const adminEmail = "admin@evaluator.local";
  const adminPassword = "Admin@123";
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await loginAs(adminEmail, adminPassword);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // ── List users ────────────────────────────────────────────────────────────
  describe("GET /api/admin/users", () => {
    it("returns paginated user list for ADMIN", async () => {
      const res = await request(app)
        .get(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.users)).toBe(true);
      expect(typeof res.body.data.total).toBe("number");
    });

    it("returns 401 without token", async () => {
      const res = await request(app).get(`${BASE_ADMIN}/users`);
      expect(res.status).toBe(401);
    });
  });

  // ── Create user ───────────────────────────────────────────────────────────
  describe("POST /api/admin/users", () => {
    const email = uniqueEmail("create");

    afterAll(() => cleanupByEmail(email));

    it("creates a TEACHER user", async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Test Teacher",
          email,
          password: "Teacher@1234",
          role: "TEACHER",
          preferredLanguage: "ENGLISH",
        });
      expect(res.status).toBe(201);
      expect(res.body.data.user.role).toBe("TEACHER");
      expect(res.body.data.user.email).toBe(email);
    });

    it("rejects duplicate email", async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Dup Teacher",
          email,
          password: "Teacher@1234",
          role: "TEACHER",
          preferredLanguage: "ENGLISH",
        });
      expect(res.status).toBe(409);
    });

    it("rejects missing required fields", async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ fullName: "No Email" });
      expect(res.status).toBe(422);
    });
  });

  // ── Get single user ───────────────────────────────────────────────────────
  describe("GET /api/admin/users/:id", () => {
    const email = uniqueEmail("getuser");
    let userId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Get User",
          email,
          password: "GetUser@1234",
          role: "STUDENT",
          preferredLanguage: "TAMIL",
        });
      userId = res.body.data.user.id;
    });

    afterAll(() => cleanupByEmail(email));

    it("returns the user by ID", async () => {
      const res = await request(app)
        .get(`${BASE_ADMIN}/users/${userId}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.user.id).toBe(userId);
    });

    it("returns 404 for unknown ID", async () => {
      const res = await request(app)
        .get(`${BASE_ADMIN}/users/00000000-0000-0000-0000-000000000000`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });
  });

  // ── Update user ───────────────────────────────────────────────────────────
  describe("PATCH /api/admin/users/:id", () => {
    const email = uniqueEmail("updateuser");
    let userId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Update Me",
          email,
          password: "Update@1234",
          role: "STUDENT",
          preferredLanguage: "ENGLISH",
        });
      userId = res.body.data.user.id;
    });

    afterAll(() => cleanupByEmail(email));

    it("updates fullName", async () => {
      const res = await request(app)
        .patch(`${BASE_ADMIN}/users/${userId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ fullName: "Updated Name" });
      expect(res.status).toBe(200);
      expect(res.body.data.user.fullName).toBe("Updated Name");
    });
  });

  // ── Change role ───────────────────────────────────────────────────────────
  describe("PATCH /api/admin/users/:id/role", () => {
    const email = uniqueEmail("rolechange");
    let userId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Role Change User",
          email,
          password: "Role@1234",
          role: "STUDENT",
          preferredLanguage: "ENGLISH",
        });
      userId = res.body.data.user.id;
    });

    afterAll(() => cleanupByEmail(email));

    it("promotes to TEACHER", async () => {
      const res = await request(app)
        .patch(`${BASE_ADMIN}/users/${userId}/role`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ role: "TEACHER" });
      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe("TEACHER");
    });
  });

  // ── Change status ─────────────────────────────────────────────────────────
  describe("PATCH /api/admin/users/:id/status", () => {
    const email = uniqueEmail("statuschange");
    let userId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Status User",
          email,
          password: "Status@1234",
          role: "STUDENT",
          preferredLanguage: "ENGLISH",
        });
      userId = res.body.data.user.id;
    });

    afterAll(() => cleanupByEmail(email));

    it("deactivates a user", async () => {
      const res = await request(app)
        .patch(`${BASE_ADMIN}/users/${userId}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ isActive: false });
      expect(res.status).toBe(200);
      expect(res.body.data.user.isActive).toBe(false);
    });

    it("reactivates a user", async () => {
      const res = await request(app)
        .patch(`${BASE_ADMIN}/users/${userId}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ isActive: true });
      expect(res.status).toBe(200);
      expect(res.body.data.user.isActive).toBe(true);
    });
  });

  // ── Delete user ───────────────────────────────────────────────────────────
  describe("DELETE /api/admin/users/:id", () => {
    const email = uniqueEmail("deleteuser");
    let userId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          fullName: "Delete Me",
          email,
          password: "Delete@1234",
          role: "STUDENT",
          preferredLanguage: "ENGLISH",
        });
      userId = res.body.data.user.id;
    });

    it("deletes the user", async () => {
      const res = await request(app)
        .delete(`${BASE_ADMIN}/users/${userId}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("returns 404 after deletion", async () => {
      const res = await request(app)
        .get(`${BASE_ADMIN}/users/${userId}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });
  });

  // ── RBAC: Non-admin cannot access admin routes ────────────────────────────
  describe("RBAC: non-admin blocked from admin routes", () => {
    const studentEmail = uniqueEmail("rbac_student");
    let studentToken: string;

    beforeAll(async () => {
      await request(app)
        .post(`${BASE_AUTH}/register`)
        .send({
          fullName: "RBAC Student",
          email: studentEmail,
          password: "Student@1234",
          confirmPassword: "Student@1234",
        });
      studentToken = await loginAs(studentEmail, "Student@1234");
    });

    afterAll(() => cleanupByEmail(studentEmail));

    it("student cannot list users", async () => {
      const res = await request(app)
        .get(`${BASE_ADMIN}/users`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    });

    it("student cannot delete a user", async () => {
      const res = await request(app)
        .delete(`${BASE_ADMIN}/users/some-id`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    });
  });
});
