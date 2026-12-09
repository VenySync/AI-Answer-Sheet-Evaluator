"""
OCR Router Tests — Phase 5

Tests POST /api/ocr/process and GET /api/ocr/status/{task_id}
using FastAPI TestClient with Celery tasks mocked.

Covers:
  - Authentication (x-internal-secret header)
  - Request validation
  - Task enqueueing (mocked Celery)
  - Status polling
  - Language routing (English / Tamil / Sinhala)
"""
import uuid
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings

client = TestClient(app)
SECRET = settings.internal_api_secret
VALID_SHEET_ID = str(uuid.uuid4())


# ─── Helpers ─────────────────────────────────────────────────────────────────

def process_payload(**overrides):
    base = {
        "answerSheetId": VALID_SHEET_ID,
        "storageKey": f"2026/{VALID_SHEET_ID}/test.png",
        "mimeType": "image/png",
        "pageCount": 1,
        "language": "ENGLISH",
        "callbackUrl": "http://localhost:4000/api/internal/ocr-callback",
        "internalSecret": SECRET,
    }
    base.update(overrides)
    return base


# ─── Health check ─────────────────────────────────────────────────────────────

def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "phase" in data
    assert "5" in data["phase"]


# ─── Authentication ───────────────────────────────────────────────────────────

def test_process_requires_secret():
    """Rejects requests with no x-internal-secret header."""
    resp = client.post("/api/ocr/process", json=process_payload())
    assert resp.status_code == 422  # FastAPI rejects missing required header


def test_process_rejects_wrong_secret():
    """Rejects requests with incorrect x-internal-secret."""
    resp = client.post(
        "/api/ocr/process",
        json=process_payload(),
        headers={"x-internal-secret": "wrong-secret"},
    )
    assert resp.status_code == 401


def test_status_requires_secret():
    """Rejects status requests with no secret."""
    resp = client.get(f"/api/ocr/status/{uuid.uuid4()}")
    assert resp.status_code == 422


def test_status_rejects_wrong_secret():
    resp = client.get(
        f"/api/ocr/status/{uuid.uuid4()}",
        headers={"x-internal-secret": "wrong"},
    )
    assert resp.status_code == 401


# ─── Validation ───────────────────────────────────────────────────────────────

def test_process_rejects_missing_fields():
    """Missing required fields → 422."""
    resp = client.post(
        "/api/ocr/process",
        json={"language": "ENGLISH"},
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 422


def test_process_rejects_invalid_uuid():
    """Non-UUID answerSheetId → 422."""
    resp = client.post(
        "/api/ocr/process",
        json=process_payload(answerSheetId="not-a-uuid"),
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 422


def test_process_rejects_empty_storage_key():
    """Empty storageKey (min_length=1) → 422."""
    resp = client.post(
        "/api/ocr/process",
        json=process_payload(storageKey=""),
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 422


# ─── Successful enqueue (Celery mocked) ──────────────────────────────────────

@patch("app.api.ocr_router.process_answer_sheet")
def test_process_enqueues_task(mock_task):
    """Valid request enqueues a Celery task and returns 202 with taskId."""
    fake_task = MagicMock()
    fake_task.id = "celery-task-abc123"
    mock_task.apply_async.return_value = fake_task

    resp = client.post(
        "/api/ocr/process",
        json=process_payload(),
        headers={"x-internal-secret": SECRET},
    )

    assert resp.status_code == 202
    body = resp.json()
    assert body["taskId"] == "celery-task-abc123"
    assert body["status"] == "QUEUED"
    mock_task.apply_async.assert_called_once()


@patch("app.api.ocr_router.process_answer_sheet")
def test_process_passes_correct_kwargs(mock_task):
    """Verify the kwargs passed to apply_async match the request."""
    fake_task = MagicMock()
    fake_task.id = "task-xyz"
    mock_task.apply_async.return_value = fake_task

    payload = process_payload(language="TAMIL", mimeType="application/pdf", pageCount=3)
    client.post(
        "/api/ocr/process",
        json=payload,
        headers={"x-internal-secret": SECRET},
    )

    call_kwargs = mock_task.apply_async.call_args[1]["kwargs"]
    assert call_kwargs["language"] == "TAMIL"
    assert call_kwargs["mime_type"] == "application/pdf"
    assert call_kwargs["page_count"] == 3
    assert call_kwargs["answer_sheet_id"] == VALID_SHEET_ID


# ─── Language routing ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("language", ["ENGLISH", "TAMIL", "SINHALA"])
@patch("app.api.ocr_router.process_answer_sheet")
def test_process_accepts_all_languages(mock_task, language):
    """All three supported languages are accepted."""
    fake_task = MagicMock()
    fake_task.id = f"task-{language}"
    mock_task.apply_async.return_value = fake_task

    resp = client.post(
        "/api/ocr/process",
        json=process_payload(language=language),
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 202


# ─── Status polling ───────────────────────────────────────────────────────────

@patch("app.api.ocr_router.celery_app")
def test_status_pending(mock_celery):
    """PENDING task returns correct status."""
    mock_result = MagicMock()
    mock_result.state = "PENDING"
    mock_result.result = None
    mock_celery.AsyncResult.return_value = mock_result

    task_id = str(uuid.uuid4())
    resp = client.get(
        f"/api/ocr/status/{task_id}",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["taskId"] == task_id
    assert body["status"] == "PENDING"
    assert body["result"] is None


@patch("app.api.ocr_router.celery_app")
def test_status_success(mock_celery):
    """SUCCESS task returns result dict."""
    mock_result = MagicMock()
    mock_result.state = "SUCCESS"
    mock_result.result = {"status": "PROCESSED", "pages": 2}
    mock_celery.AsyncResult.return_value = mock_result

    task_id = str(uuid.uuid4())
    resp = client.get(
        f"/api/ocr/status/{task_id}",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "SUCCESS"
    assert body["result"]["pages"] == 2


@patch("app.api.ocr_router.celery_app")
def test_status_failure(mock_celery):
    """FAILURE state is surfaced correctly."""
    mock_result = MagicMock()
    mock_result.state = "FAILURE"
    mock_result.result = None
    mock_celery.AsyncResult.return_value = mock_result

    resp = client.get(
        f"/api/ocr/status/some-task-id",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "FAILURE"
