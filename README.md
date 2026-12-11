# AI-Based Multilingual Handwritten Answer Sheet Evaluation System

> Research-Level System · Tamil · Sinhala · English

---

## Phases

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Architecture, scaffold, DB schema | ✅ Complete |
| 2 | Authentication, User Management, RBAC | ✅ Complete |
| 3 | Exam & Question Management | ✅ Complete |
| 4 | Answer Sheet Upload Pipeline | ✅ Complete |
| 5 | OCR Pipeline (PaddleOCR + TrOCR) | ✅ Complete |
| 6 | NLP Evaluation (LaBSE, Rubric Scoring) | ✅ Complete |
| 7 | Teacher Review & Approval Workflow | ✅ Complete |
| 8 | Student Results & Feedback | ✅ Complete |
| 9 | Research Dashboard & Metrics | ✅ Complete |
| 10 | Analytics, Audit, Re-evaluation | ⏳ Pending |
| 11 | Docker hardening & Documentation | ⏳ Pending |

---

## Phase 9 — What Was Completed

### Research Dashboard & Metrics

**Access control:** RESEARCHER and ADMIN roles only. Students, Teachers blocked (403).

#### Database (migration `20261213000000_phase9_ground_truth`)

| Model | Purpose |
|-------|---------|
| `GroundTruthTranscript` | Verified human transcription per page. CER/WER computed only when this record exists. |

#### Backend — New research module

| Endpoint | Description |
|----------|-------------|
| `GET /api/research/summary` | System-wide counts (sheets, pages, evaluations, reviews, publications, ground truth), language distribution, processing rates |
| `GET /api/research/ocr-metrics` | CER/WER per language+engine (null when no ground truth), engine usage stats, processing times (avg/median/p95) |
| `GET /api/research/evaluation-metrics` | MAE, RMSE, normalised MAE, teacher modification rate — overall and per language |
| `GET /api/research/processing-performance` | OCR + NLP timing stats, engine breakdown, failure counts |
| `POST /api/research/ground-truth` | Add/update verified ground truth (upsert by page ID) |
| `GET /api/research/ground-truth` | List ground truth entries |
| `GET /api/research/export/evaluation.csv` | Privacy-safe aggregate evaluation metrics CSV |
| `GET /api/research/export/ocr.csv` | Privacy-safe OCR metrics CSV |

**Tests:** 56 new tests (34 unit + 22 integration) · **237/237 total backend tests pass**

#### Metric implementations

| Metric | Implementation | Ground truth required |
|--------|---------------|----------------------|
| CER | Wagner-Fischer edit distance on character arrays | ✓ |
| WER | Wagner-Fischer edit distance on word arrays | ✓ |
| MAE | Mean absolute error on (aiMark, teacherMark) pairs | No (from approved reviews) |
| RMSE | Root mean squared error | No |
| Teacher modification rate | Fraction of criteria where teacher changed AI mark | No |
| Processing times | avg/median/p95/min/max per engine | No |

#### Frontend — Researcher pages (4 new, 0 TS errors, clean build)

| Page | Description |
|------|-------------|
| `/researcher/dashboard` | System overview: summary cards, rate gauges, language distribution, ground-truth status, quick links; date/language filters; CSV download buttons |
| `/researcher/ocr-metrics` | CER/WER table (with "N/A — no ground truth" notice when missing), engine usage + confidence table, processing time stats |
| `/researcher/metrics` | MAE/RMSE/teacher-modification overall + per-language breakdown, processing performance; AI disclaimer always visible |
| `/researcher/ground-truth` | Add/update verified transcriptions (page ID + text + language + notes); list existing entries |

#### Documented limitations (honesty-first)

| Metric | Limitation |
|--------|-----------|
| CER/WER for Tamil | Tesseract `tam` tessdata is printed-text trained; handwritten accuracy ~40–60%. Ground truth needed for real CER/WER. |
| CER/WER for Sinhala | Same limitation as Tamil. No handwritten Sinhala OCR model exists in open source. |
| MAE/RMSE | Measures AI-vs-teacher agreement on the reviewed sample only. Does not measure grading correctness. |
| AI similarity score | LaBSE cosine similarity is a semantic proxy, not a verified grading signal. Never reported as "accuracy". |

#### Privacy safeguards

- CSV exports aggregate by language/exam only — no student names, emails, or IDs
- Research endpoints return zero personal information about students
- Ground truth is indexed by page ID only, not by student name

---

## Phase 8 — What Was Completed

### Result Publication Workflow

```
AI Evaluation (Phase 6)
→ Teacher Review + Approval (Phase 7)
→ Teacher/Admin Publication (Phase 8)   ← NEW
→ Student Result Visibility (Phase 8)   ← NEW
```

**Invariants:**
- Only `APPROVED` TeacherReview records can be published — no other status
- Rejected reviews are permanently blocked from publication
- Duplicate publication returns 409 Conflict
- Withdrawn results are immediately hidden from students
- Published marks are never edited directly — withdrawal + re-publish is the audited path
- Students can only see `PUBLISHED` records for their own exams
- Original AI scores and teacher review audit are never modified

### Database (migration `20261212000000_phase8_published_results`)

| Model | Purpose |
|-------|---------|
| `PublishedResult` | Official result per answer sheet; snapshots approved marks, percentage, grade, feedback |
| `PublishedQuestionMark` | Per-question approved mark snapshot; immutable after publication |

New enum: `ResultStatus` (`PUBLISHED`, `WITHDRAWN`)

### Backend (25 new tests → 181/181 total)

**Teacher/Admin endpoints:**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/results/pending-publication` | TEACHER/ADMIN | APPROVED reviews awaiting publication |
| GET | `/api/results` | TEACHER/ADMIN | All published results (paginated) |
| GET | `/api/results/:id` | TEACHER/ADMIN | Full result detail including student info |
| POST | `/api/results/:reviewId/publish` | TEACHER/ADMIN | Publish result (optional feedback + grade) |
| POST | `/api/results/:id/withdraw` | TEACHER/ADMIN | Withdraw with mandatory reason |
| POST | `/api/results/:id/feedback` | TEACHER/ADMIN | Update student-visible feedback |

**Student endpoints:**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/student/results` | STUDENT | List own published results (search + pagination) |
| GET | `/api/student/results/:id` | STUDENT | Result detail (no internal fields) |

**Grade calculation:** `percentage = (approvedMarks / maxMarks) × 100`, capped at 100. Grade is optional — stored only if provided at publication time. No hardcoded grading scale.

### Frontend (29-page build, 0 TS errors)

| Page | Description |
|------|-------------|
| `/student/results` | Paginated list of published results with search, percentage colouring, grade, publication date |
| `/student/results/[id]` | Full result detail: exam info, question-wise marks table, percentage, grade, teacher feedback. No internal AI/audit data exposed |
| `/teacher/results` | Two-tab publication management: Pending (approve + publish with feedback/grade) and Published (view + withdraw with reason) |

**Dashboard updates:**
- Student dashboard: "View Results" card now live → `/student/results`
- Teacher dashboard: "Publish Results" card added → `/teacher/results`

### Security

- Students are RBAC-restricted to `STUDENT` role on `/api/student/results/*`
- Ownership check on every student detail request (403 on mismatch)
- WITHDRAWN results return 404 to students (not visible)
- No internal fields (publishedBy, reviewId, withdrawReason, audit) exposed to students
- Teachers and Admins see full detail including student info and audit fields

---

## Phase 7 — What Was Completed

### Teacher Review & Approval Workflow

**New DB models:** `TeacherReview`, `ReviewedCriterionMark`, `TeacherReviewAction`

**Status flow:** `PENDING_REVIEW → APPROVED / REJECTED / NEEDS_REVISION`

**Backend routes:**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/reviews` | TEACHER/ADMIN | Create review from completed evaluation (idempotent) |
| GET | `/api/reviews` | TEACHER/ADMIN | List reviews (filterable by status/examId, paginated) |
| GET | `/api/reviews/:id` | TEACHER/ADMIN | Full review detail with criteria, OCR pages, audit log |
| PATCH | `/api/reviews/:id/approve` | TEACHER/ADMIN | Approve with optional criterion mark overrides |
| PATCH | `/api/reviews/:id/reject` | TEACHER/ADMIN | Reject with mandatory reason |
| PATCH | `/api/reviews/:id/request-revision` | TEACHER/ADMIN | Mark NEEDS_REVISION |
| PATCH | `/api/reviews/:id/marks/:markId` | TEACHER/ADMIN | Edit one criterion mark (validated ≥0, ≤max) |
| POST | `/api/reviews/:id/comment` | TEACHER/ADMIN | Add comment without changing status |
| POST | `/api/reviews/:id/reopen` | ADMIN only | Reopen approved/rejected review |
| GET | `/api/answer-sheets/:id/review` | TEACHER/ADMIN | Get review by answer sheet ID |

**Key invariants enforced:**
- Original AI scores never modified — teacher edits stored in `ReviewedCriterionMark` only
- Approved marks ≥ 0 and ≤ criterion max marks (validated server-side)
- One review per answer sheet (unique constraint)
- Duplicate approval returns 409
- Approved reviews can only be reopened by ADMIN
- Rejected reviews cannot be published (enforced by status)
- Full immutable audit trail in `TeacherReviewAction`

**Tests:** 30 new integration tests · **156/156 total backend tests pass**

**Frontend pages:**
- `/teacher/reviews` — review dashboard: summary cards (pending/approved/rejected/revision), filterable paginated table, status badges
- `/teacher/reviews/[id]` — full review page: student info, exam details, OCR text preview, per-criterion mark editing with inline validation, approve/reject/revision/comment/reopen modals, audit timeline
- `/teacher/answer-sheets/[id]/review` — smart redirect that creates or opens the review for a given sheet
- Teacher dashboard updated: "Review AI Marks" card now live
- Evaluation page updated: "Start Teacher Review →" link on COMPLETED evaluations

---

## Phase 6 — What Was Completed

### NLP Model: LaBSE

**Model:** `google/labse` via `sentence-transformers==2.7.0`

| Property | Detail |
|----------|--------|
| Languages | 109 languages including Tamil and Sinhala |
| Approach | Multilingual sentence embeddings + cosine similarity |
| Model size | ~471 MB (downloaded from HuggingFace on first run) |
| CPU compatible | ✓ No GPU required |
| Fallback | `paraphrase-MiniLM-L6-v2` (~80 MB, English only) |

**Scoring:** similarity score (0–1) × criterion max marks = awarded marks (proportional, non-negative, capped at max)

**Documented limitation:** Semantic similarity is a proxy for correctness, not a perfect grading signal. For Tamil and Sinhala, LaBSE embeddings are supported but may underperform on highly domain-specific answer text. All scores are provisional and require teacher approval.

### Backend (Phase 6)

**New routes:**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/answer-sheets/:id/evaluation` | JWT | AI scores grouped by question (students: own only) |
| POST | `/api/answer-sheets/:id/evaluation/trigger` | TEACHER/ADMIN | Trigger or re-trigger evaluation |
| POST | `/api/internal/evaluation-callback` | x-internal-secret | AI service posts scores |

**Flow:**
1. OCR callback completes → `setImmediate` auto-dispatches evaluation job
2. Backend sets `evaluationStatus → QUEUED`, sends job to `POST /api/evaluation/process`
3. Celery worker fetches OCR text + marking criteria → LaBSE scores each criterion → posts to callback
4. Backend saves `AiScore` rows, sets `evaluationStatus → COMPLETED`

**New DB models:** `AiScore` (per criterion: studentText, referenceText, similarityScore, awardedMarks, maxMarks, rationale, modelUsed, processingTimeMs) + `EvaluationStatus` enum on `AnswerSheet`

**Tests:** 14 new integration tests (evaluation: 14) · **126/126 total backend tests pass**

### AI Service (Phase 6)

**New files:**
- `app/api/evaluation_router.py` — `POST /api/evaluation/process`, `GET /api/evaluation/status/{id}`
- `app/workers/evaluation_tasks.py` — Celery task: fetch OCR + criteria → LaBSE score → callback; 3-attempt retry
- `app/services/nlp_engine.py` — LaBSE + MiniLM wrapper; `score_criterion`, `score_question`

**Tests:** 74/74 AI service tests pass, 16 skipped (cv2/Poppler not installed in dev)

**Multilingual test coverage:**

| Language | Correct answer | Partial answer | Incorrect | Blank |
|----------|---------------|----------------|-----------|-------|
| English | ✓ | ✓ | ✓ | ✓ |
| Tamil | ✓ | ✓ | ✓ | ✓ |
| Sinhala | ✓ | ✓ | ✓ | ✓ |

All tested with mocked LaBSE (no model download required in CI). Integration testing against real LaBSE requires running the AI service with `sentence-transformers` installed.

### Frontend (Phase 6)

- `frontend/src/lib/evaluationApi.ts` — typed client with `getEvaluation`, `triggerEvaluation`, color helpers
- `frontend/src/app/teacher/answer-sheets/[id]/evaluation/page.tsx` — full evaluation detail page:
  - Per-question score cards with expandable criteria
  - Per-criterion: student OCR text, marking criterion text, similarity score badge, awarded/max marks, AI rationale, model used, processing time
  - Status-driven UI: NOT_STARTED → start button, QUEUED/PROCESSING → spinner + auto-poll, COMPLETED → scores, FAILED → retry
  - Mandatory prominent AI disclaimer: *"AI-generated marks are suggestions only. A teacher must review and approve all marks before they become official."*
  - Re-evaluate button for teachers/admins
- OCR detail page updated: "View AI Evaluation Results →" link when OCR is PROCESSED

### New environment variables (Phase 6)

| Variable | Default | Description |
|----------|---------|-------------|
| `HF_HOME` | `/app/.cache/huggingface` | HuggingFace model cache (set in Docker; mount as named volume) |

### Infrastructure updates

- `docker-compose.yml`: `hf_cache` named volume for persistent LaBSE model storage
- `Dockerfile`: `sentence-transformers==2.7.0` install step added
- `requirements.txt`: `sentence-transformers==2.7.0` with full capability documentation
- `next.config.ts` → `next.config.mjs` (Next.js 14.2.3 compatibility fix)

---

## Phase 5 — What Was Completed

### OCR Language Support Matrix

| Engine | English HW | Tamil HW | Sinhala HW | Notes |
|--------|-----------|----------|------------|-------|
| PaddleOCR (PP-OCRv4) | ✓ | ✗ | ✗ | Supports 80+ languages, NOT Tamil/Sinhala |
| TrOCR (trocr-base-handwritten) | ✓ fallback | ✗ | ✗ | English only, trained on IAM/CVL |
| Tesseract 5 | ✓ | △ limited | △ limited | tam/sin tessdata, printed+semi-hw only |

**Strategy:** English → PaddleOCR (fallback TrOCR if confidence < 0.5) · Tamil/Sinhala → Tesseract 5

**Documented limitation:** No production-ready open-source model exists for handwritten Tamil or Sinhala OCR. Tesseract accuracy is 40–60% for semi-handwritten text. Custom-trained models are recommended for Phase 9.

**All OCR output is unverified AI-generated text.** Teacher verification is mandatory before use in evaluation (enforced at API and frontend).

### Backend (Phase 5)

**New routes:**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/answer-sheets/:id/ocr` | JWT | OCR results per page (students: own only) |
| POST | `/api/internal/ocr-callback` | x-internal-secret | AI service posts OCR results |
| POST | `/api/internal/register-pages` | x-internal-secret | AI service registers page records |

**Flow:**
1. Student uploads → answer sheet saved → `setImmediate` triggers OCR dispatch
2. Backend sets status → `PROCESSING`, sends job to AI service (`POST /api/ocr/process`)
3. Celery worker processes pages → preprocesses → OCR → posts results to `/api/internal/ocr-callback`
4. Backend saves `OcrResult` rows, sets status → `PROCESSED`

**New DB models:** `OcrResult` (per page: rawText, confidence, ocrEngine, languageDetected, processingTimeMs, metadata)

**Tests:** 19 new integration tests (internal: 10, ocr: 9) · 112/112 total backend tests pass

### AI Service (Phase 5)

**New files:**
- `app/api/ocr_router.py` — `POST /api/ocr/process` (enqueue), `GET /api/ocr/status/{task_id}`
- `app/workers/ocr_tasks.py` — Celery task: load → split pages → preprocess → OCR → callback
- `app/services/ocr_engine.py` — PaddleOCR + TrOCR + Tesseract wrapper with language routing
- `app/services/image_preprocessor.py` — deskew + adaptive threshold (OpenCV, lazy import)
- `app/services/pdf_splitter.py` — pdf2image PDF→PNG page splitter

**Tests:** 41 passed, 16 skipped (preprocessing skipped when cv2 not installed; integration skipped without Poppler)

**Retry policy:** 3 attempts, exponential backoff (30s → 60s → 120s). Permanent failure triggers `FAILED` callback.

### Frontend (Phase 5)

- `frontend/src/lib/ocrApi.ts` — `getOcrResults()`, engine label helpers, confidence colouring
- `frontend/src/app/teacher/answer-sheets/[id]/page.tsx` — per-page OCR results with confidence badges, engine labels, language tags, AI disclaimer banner, live status polling (auto-refresh while PROCESSING)

### New environment variables (Phase 5)

| Variable | Default | Description |
|----------|---------|-------------|
| `INTERNAL_API_SECRET` | *(required)* | Shared secret for AI service ↔ backend callbacks |
| `AI_SERVICE_UPLOAD_DIR` | `./uploads` | Upload directory path as seen by the AI service |
| `PDF_RASTER_DPI` | `200` | PDF rasterisation DPI (200 = fast, 300 = higher quality) |

---

## Phase 4 — What Was Completed

### Backend

**Upload API**

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/answer-sheets/upload` | STUDENT / ADMIN | Upload an answer sheet (multipart/form-data, field: `answerSheet`) |
| GET | `/api/answer-sheets` | JWT | Paginated list; students see only their own |
| GET | `/api/answer-sheets/:id` | JWT | Full detail of one submission |
| GET | `/api/answer-sheets/:id/status` | JWT | Lightweight status poll |
| GET | `/api/answer-sheets/:id/file` | JWT | Stream raw file to authorised user |
| DELETE | `/api/answer-sheets/:id` | JWT | Delete PENDING sheet (student: own only; admin: any) |

**File validation**
- Accepted types: PDF, JPG/JPEG, PNG
- Validated on magic bytes (not just the MIME header or file extension)
- Configured max size (default 20 MB, overridable via `MAX_UPLOAD_SIZE_MB`)
- One submission per student per exam enforced at DB level (`@@unique([studentId, examId])`)

**Storage**
- Files stored **outside the web root** (`./uploads/` by default, configurable via `UPLOAD_DIR`)
- Internal storage key format: `{year}/{examId}/{uuid}{ext}` — never returned in any API response
- Path-traversal guard (`safeJoin`) in `storageService.ts`
- Abstracted behind `saveFile` / `deleteFile` / `getFilePath` interface ready for S3 swap

**Security**
- Students cannot read or delete another student's sheet
- Teachers and Admins can list / view all sheets
- `storageKey` (filesystem path) is stripped from every API response
- `fileSizeBytes` serialised as `string` in JSON (BigInt safety)

**New packages**
- `multer` + `@types/multer` — multipart upload with in-memory buffer (validation before disk write)
- `file-type@16` — CJS-compatible magic-byte detection
- `pdf-parse` + `@types/pdf-parse` — PDF page-count extraction

**Tests**
- 15 new integration tests for the answer-sheets module
- 93/93 total tests pass (auth: 13, admin: 15, exams: 20, questions: 15, marking-schemes: 15, answer-sheets: 15)

### Frontend

**Student pages**
- `/student/answer-sheets` — paginated submission list with status badges and delete
- `/student/answer-sheets/upload` — drag-and-drop upload form with real-time progress bar, client-side file-type/size validation, exam selector

**Teacher / Admin pages**
- `/teacher/answer-sheets` — full submission table filterable by exam ID, student ID, and status; view/delete actions

**Dashboard updates**
- Student dashboard: "Submit Answer Sheet" card is now live with Upload and My Submissions links
- Teacher dashboard: new "Student Submissions" card linking to `/teacher/answer-sheets`

### New environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `UPLOAD_DIR` | `./uploads` | Directory where answer sheet files are stored (outside web root) |
| `MAX_UPLOAD_SIZE_MB` | `20` | Maximum upload size in megabytes |

---

## Phase 3 — What Was Completed

### Backend

**Subject Management**
- `GET    /api/exams/subjects` — list all subjects
- `POST   /api/exams/subjects` — create subject (TEACHER / ADMIN)

**Exam CRUD**
- `GET    /api/exams` — paginated, filterable list
- `POST   /api/exams` — create exam (TEACHER / ADMIN)
- `GET    /api/exams/:id` — get exam with questions and marking scheme
- `PATCH  /api/exams/:id` — update exam
- `DELETE /api/exams/:id` — delete exam

**Question CRUD**
- `GET    /api/exams/:examId/questions` — list questions
- `POST   /api/exams/:examId/questions` — create question
- `GET    /api/exams/:examId/questions/:id` — single question
- `PATCH  /api/exams/:examId/questions/:id` — update question
- `DELETE /api/exams/:examId/questions/:id` — delete question

**Marking Scheme CRUD**
- `GET    /api/exams/:examId/marking-scheme` — get scheme
- `POST   /api/exams/:examId/marking-scheme` — create scheme
- `PATCH  /api/exams/:examId/marking-scheme` — update scheme
- `DELETE /api/exams/:examId/marking-scheme` — delete scheme

**Tests**
- 65 new integration tests (exams: 20, questions: 15, marking-schemes: 15 + existing 15 each for auth/admin)
- All 78 Phase 2+3 tests pass

### Frontend (Phase 3)
- `/teacher/exams` — exam list with create/delete
- `/teacher/exams/create` — create exam form
- `/teacher/exams/[id]` — exam detail with questions list
- `/teacher/exams/[id]/edit` — edit exam
- `/teacher/exams/[id]/questions` — full question management
- `/teacher/exams/[id]/questions/create` — add question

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
- Deactivated users blocked on every request

**Tests** — 28 integration tests covering all auth and admin endpoints

### Frontend (Phase 2)
- `/login`, `/register`, `/forgot-password`, `/reset-password`
- `/admin/dashboard`, `/admin/users`, `/admin/users/create`, `/admin/users/[id]`
- Role dashboards: `/student/dashboard`, `/teacher/dashboard`, `/researcher/dashboard`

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

### 1. Clone and configure environment

```bash
cp .env.example .env
# Edit .env — set DATABASE_URL, JWT_SECRET, UPLOAD_DIR, MAX_UPLOAD_SIZE_MB
```

### 2. Start PostgreSQL and Redis via Docker

```bash
docker compose up postgres redis -d
```

### 3. Backend setup

```bash
cd backend
npm install
npx prisma migrate deploy
npm run db:seed          # creates admin@evaluator.local / Admin@123
npm run dev              # starts on http://localhost:4000
```

### 4. Frontend setup

```bash
cd frontend
npm install
npm run dev              # starts on http://localhost:3000
```

### 5. AI Service setup (optional for Phase 4)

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
93 tests cover auth, admin CRUD, RBAC, exam/question/marking-scheme management, and answer-sheet upload.

---

## Default Admin Account

| Field | Value |
|-------|-------|
| Email | admin@evaluator.local |
| Password | Admin@123 |

**Change this password immediately after first login.**

---

## API Documentation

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

### Answer Sheet Upload Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/answer-sheets/upload` | STUDENT / ADMIN | Upload answer sheet file (field: `answerSheet`) |
| GET | `/api/answer-sheets` | JWT | List submissions (paginated; students see own only) |
| GET | `/api/answer-sheets/:id` | JWT | Get single submission detail |
| GET | `/api/answer-sheets/:id/status` | JWT | Poll upload status |
| GET | `/api/answer-sheets/:id/file` | JWT | Download / view the raw file |
| DELETE | `/api/answer-sheets/:id` | JWT | Delete PENDING submission |

**Upload request (multipart/form-data)**

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `answerSheet` | File | Yes | PDF, JPG, JPEG, or PNG; max 20 MB |
| `examId` | string | Yes | UUID of the target exam |
| `notes` | string | No | Optional student notes |

---

## User Roles

| Role | Registration | Permissions |
|------|-------------|-------------|
| STUDENT | Public self-register | Submit answer sheets, view own results |
| TEACHER | Admin creates account | Manage exams, view all submissions, review AI marks |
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
- Rate limiting: 10 requests per 15 min on auth endpoints (disabled in test environment)
- Helmet security headers on all responses
- CORS restricted to configured origins
- File uploads validated on magic bytes before writing to disk
- Storage keys (filesystem paths) never exposed in API responses
- Path-traversal guard on all file operations
- AI marks can never become official results without teacher approval (enforced in DB and API)

---

## Project Structure

```
project-root/
├── frontend/                   Next.js app (TypeScript + Tailwind)
│   └── src/app/
│       ├── student/
│       │   ├── dashboard/      Student dashboard
│       │   ├── answer-sheets/  Submission list
│       │   └── answer-sheets/upload/  Upload form
│       ├── teacher/
│       │   ├── dashboard/      Teacher dashboard
│       │   ├── exams/          Exam management
│       │   └── answer-sheets/  View all submissions
│       └── admin/              Admin user management
├── backend/                    Express API (TypeScript + Prisma)
│   ├── prisma/                 Schema, migrations, seed
│   ├── uploads/                Answer sheet storage (outside web root)
│   └── src/
│       ├── config/             Database and app config
│       ├── middleware/         Auth, RBAC, validation, rate limiting
│       ├── modules/
│       │   ├── auth/           Register, login, password management
│       │   ├── admin/          User management (ADMIN only)
│       │   ├── exams/          Exam / question / marking-scheme CRUD
│       │   └── answer-sheets/  Upload pipeline + storage
│       └── utils/              Logger, email, JWT helpers, storageService
├── ai-service/                 FastAPI + Celery (Python)
├── docker-compose.yml
├── .env.example
└── README.md
```
