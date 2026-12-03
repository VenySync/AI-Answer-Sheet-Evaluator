# AI-Based Multilingual Handwritten Answer Sheet Evaluation System

> Research-Level System · Tamil · Sinhala · English

---

## Phases

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Architecture, scaffold, DB schema | ✅ Complete |
| 2 | Authentication, User Management, RBAC | ✅ Complete |
| 3 | Exam & Question Management | ✅ Complete |
| 4 | Answer Sheet Upload Pipeline | ⏳ Pending |
| 5 | OCR Pipeline (PaddleOCR + TrOCR) | ⏳ Pending |
| 6 | NLP Evaluation (LaBSE, Rubric Scoring) | ⏳ Pending |
| 7 | Teacher Review & Approval Workflow | ⏳ Pending |
| 8 | Student Results & Feedback | ⏳ Pending |
| 9 | Research Dashboard & Metrics | ⏳ Pending |
| 10 | Analytics, Audit, Re-evaluation | ⏳ Pending |
| 11 | Docker hardening & Documentation | ⏳ Pending |

---

## Phase 2 — What Was Completed

### Backend (Node.js / Express / TypeScript / Prisma)

**Authentication**
- `POST /api/auth/register` — Student self-registration (role always forced to `STUDENT`)
- `POST /api/auth/login` — Email + password login; JWT issued in HttpOnly cookie and response body
- `POST /api/auth/logout` — Clears HttpOnly cookie
- `GET  /api/auth/me` — Returns authenticated user's profile
- `POST /api/auth/forgot-password` — Sends reset link (console in dev, email in prod)
- `POST /api/auth/reset-password` — Resets password with single-use token (expires in 60 min)
- `POST /api/auth/change-password` — Authenticated password change; clears session after

**Admin User Management**
- `GET    /api/admin/users` — Paginated, searchable, filterable user list (ADMIN only)
- `GET    /api/admin/users/:id` — Fetch single user
- `POST   /api/admin/users` — Create user with any role
- `PATCH  /api/admin/users/:id` — Update name and language
- `PATCH  /api/admin/users/:id/role` — Change role (admin cannot demote themselves)
- `PATCH  /api/admin/users/:id/status` — Activate or deactivate (admin cannot deactivate themselves)
- `DELETE /api/admin/users/:id` — Delete user (admin cannot delete themselves)

**Security**
- Passwords hashed with bcrypt (12 rounds)
- JWT in HttpOnly, Secure, SameSite cookies
- JWT also returned in body for SPA in-memory token storage
- Role-based access control via `authorize()` middleware
- Input validation via Zod on every endpoint
- Rate limiting: 10 req / 15 min on auth endpoints; 200 req / 15 min globally (disabled in test)
- Helmet security headers
- CORS restricted to configured origins
- Deactivated users blocked on every request (checked in `authenticate` middleware)

**Tests**
- 28 integration tests covering all auth and admin API endpoints — all passing
- Tests use the real PostgreSQL database (clean up after each run)

### Frontend (Next.js 14 / TypeScript / Tailwind CSS)

**Auth pages**
- `/login` — Email + password with error display and toast feedback
- `/register` — Student self-registration with language preference
- `/forgot-password` — Request reset link (user-enumeration safe)
- `/reset-password` — Token-based password reset

**Admin pages**
- `/admin/dashboard` — Live stats (total users, per-role counts)
- `/admin/users` — Searchable, filterable paginated user table with activate/deactivate
- `/admin/users/create` — Create a user with any role
- `/admin/users/[id]` — View details, change role, activate/deactivate, delete

**Role dashboards (protected)**
- `/student/dashboard`, `/teacher/dashboard`, `/researcher/dashboard`

**Infrastructure**
- `AuthContext` — Global auth state, login/logout
- `useRequireAuth` hook — Redirects unauthenticated or wrong-role users
- `apiClient` — Axios with HttpOnly cookie + in-memory token fallback
- `/unauthorized` page

---

## Technology Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript, Prisma, PostgreSQL |
| AI Service | Python, FastAPI, Celery, Redis |
| Database | PostgreSQL 16 |
| Queue | Redis 7 |
| Deployment | Docker, Docker Compose |

---

## Quick Start (Local Development)

### Prerequisites

- Node.js 20+
- Python 3.11+
- Docker + Docker Compose (for PostgreSQL & Redis)
- npm

---

### 1. Clone and configure environment

```bash
cp .env.example .env
# Edit .env — set DATABASE_URL and JWT_SECRET at minimum
```

---

### 2. Start PostgreSQL and Redis via Docker

```bash
docker compose up postgres redis -d
```

---

### 3. Backend setup

```bash
cd backend
npm install
npx prisma migrate deploy
npm run db:seed          # creates admin@evaluator.local / Admin@123
npm run dev              # starts on http://localhost:4000
```

---

### 4. Frontend setup

```bash
cd frontend
npm install
npm run dev              # starts on http://localhost:3000
```

---

### 5. AI Service setup (optional for Phase 2)

```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate      # Windows
pip install fastapi uvicorn pydantic pydantic-settings
uvicorn app.main:app --reload --port 8000
```

---

## Running Tests

```bash
cd backend
npm test
```

Tests require a running PostgreSQL instance (`docker compose up postgres -d`).  
28 tests cover auth, admin CRUD, RBAC, rate limiting, and deactivated-user enforcement.

---

## Default Admin Account

| Field | Value |
|-------|-------|
| Email | admin@evaluator.local |
| Password | Admin@123 |

**Change this password immediately after first login.**

---

## API Documentation

The backend auto-generates OpenAPI docs at:  
`http://localhost:4000` (Swagger will be added in Phase 3)

### Auth Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | Public | Student self-registration |
| POST | `/api/auth/login` | Public | Email + password login |
| POST | `/api/auth/logout` | JWT | Logout and clear cookie |
| GET | `/api/auth/me` | JWT | Get own profile |
| POST | `/api/auth/forgot-password` | Public | Request password reset email |
| POST | `/api/auth/reset-password` | Public | Reset with token |
| POST | `/api/auth/change-password` | JWT | Change password (authenticated) |

### Admin User Management Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/admin/users` | ADMIN | List users (paginated, searchable) |
| GET | `/api/admin/users/:id` | ADMIN | Get user by ID |
| POST | `/api/admin/users` | ADMIN | Create user (any role) |
| PATCH | `/api/admin/users/:id` | ADMIN | Update name / language |
| PATCH | `/api/admin/users/:id/role` | ADMIN | Change role |
| PATCH | `/api/admin/users/:id/status` | ADMIN | Activate / deactivate |
| DELETE | `/api/admin/users/:id` | ADMIN | Delete user |

---

## User Roles

| Role | Registration | Permissions |
|------|-------------|-------------|
| STUDENT | Public self-register | Submit answer sheets, view own results |
| TEACHER | Admin creates account | Manage exams, review AI marks |
| RESEARCHER | Admin creates account | Access research dashboard, model metrics |
| ADMIN | Seeded or admin creates | Full system access |

> **Important:** Public registration always creates STUDENT accounts.  
> Only an ADMIN can create TEACHER, RESEARCHER, or ADMIN accounts.

---

## Security Architecture

- Passwords hashed with bcrypt (12 rounds)
- JWT stored in HttpOnly, Secure, SameSite cookies
- JWT also returned in response body for SPA/API clients
- Role-based authorization on every protected endpoint
- Password reset tokens expire after 60 minutes (configurable)
- Reset tokens stored hashed-equivalent (single-use, cleared after use)
- Rate limiting: 10 requests per 15 min on auth endpoints (disabled in test environment)
- Helmet security headers on all responses
- CORS restricted to configured origins
- AI marks can never become official results without teacher approval (enforced in DB and API)

---

## Project Structure

```
project-root/
├── frontend/           Next.js app (TypeScript + Tailwind)
├── backend/            Express API (TypeScript + Prisma)
│   ├── prisma/         Database schema, migrations, seed
│   └── src/
│       ├── config/     Database and app config
│       ├── middleware/  Auth, RBAC, validation, rate limiting
│       ├── modules/
│       │   ├── auth/   Register, login, password management + tests
│       │   └── admin/  User management (ADMIN only) + tests
│       └── utils/      Logger, email, JWT helpers
├── ai-service/         FastAPI + Celery (Python)
├── docker-compose.yml
├── .env.example
└── README.md
```
