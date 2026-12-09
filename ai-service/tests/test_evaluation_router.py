"""
Evaluation Router Tests — Phase 6

Tests POST /api/evaluation/process and GET /api/evaluation/status/{task_id}
with Celery tasks mocked.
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


def process_payload(**overrides):
    base = {
        "answerSheetId": VALID_SHEET_ID,
        "callbackUrl": "http://localhost:4000/api/internal/evaluation-callback",
        "internalSecret": SECRET,
    }
    base.update(overrides)
    return base


# ─── Authentication ───────────────────────────────────────────────────────────

def test_process_requires_secret():
    resp = client.post("/api/evaluation/process", json=process_payload())
    assert resp.status_code == 422


def test_process_rejects_wrong_secret():
    resp = client.post(
        "/api/evaluation/process",
        json=process_payload(),
        headers={"x-internal-secret": "wrong"},
    )
    assert resp.status_code == 401


def test_status_requires_secret():
    resp = client.get(f"/api/evaluation/status/{uuid.uuid4()}")
    assert resp.status_code == 422


def test_status_rejects_wrong_secret():
    resp = client.get(
        f"/api/evaluation/status/{uuid.uuid4()}",
        headers={"x-internal-secret": "wrong"},
    )
    assert resp.status_code == 401


# ─── Validation ───────────────────────────────────────────────────────────────

def test_process_rejects_missing_fields():
    resp = client.post(
        "/api/evaluation/process",
        json={"callbackUrl": "http://x"},
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 422


def test_process_rejects_invalid_uuid():
    resp = client.post(
        "/api/evaluation/process",
        json=process_payload(answerSheetId="not-a-uuid"),
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 422


# ─── Enqueue (Celery mocked) ──────────────────────────────────────────────────

@patch("app.api.evaluation_router.evaluate_answer_sheet")
def test_enqueue_returns_202_with_task_id(mock_task):
    fake_task = MagicMock()
    fake_task.id = "eval-task-abc"
    mock_task.apply_async.return_value = fake_task

    resp = client.post(
        "/api/evaluation/process",
        json=process_payload(),
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 202
    body = resp.json()
    assert body["taskId"] == "eval-task-abc"
    assert body["status"] == "QUEUED"
    mock_task.apply_async.assert_called_once()


@patch("app.api.evaluation_router.evaluate_answer_sheet")
def test_enqueue_passes_correct_kwargs(mock_task):
    fake_task = MagicMock()
    fake_task.id = "task-xyz"
    mock_task.apply_async.return_value = fake_task

    client.post(
        "/api/evaluation/process",
        json=process_payload(),
        headers={"x-internal-secret": SECRET},
    )
    kwargs = mock_task.apply_async.call_args[1]["kwargs"]
    assert kwargs["answer_sheet_id"] == VALID_SHEET_ID
    assert "callback_url" in kwargs
    assert "internal_secret" in kwargs


# ─── Status polling ───────────────────────────────────────────────────────────

@patch("app.api.evaluation_router.celery_app")
def test_status_queued(mock_celery):
    mock_result = MagicMock()
    mock_result.state = "PENDING"
    mock_result.result = None
    mock_celery.AsyncResult.return_value = mock_result

    task_id = str(uuid.uuid4())
    resp = client.get(
        f"/api/evaluation/status/{task_id}",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["taskId"] == task_id
    assert body["status"] == "PENDING"
    assert body["result"] is None


@patch("app.api.evaluation_router.celery_app")
def test_status_completed(mock_celery):
    mock_result = MagicMock()
    mock_result.state = "SUCCESS"
    mock_result.result = {"status": "COMPLETED", "scores": 4}
    mock_celery.AsyncResult.return_value = mock_result

    resp = client.get(
        f"/api/evaluation/status/some-id",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    assert resp.json()["result"]["scores"] == 4


@patch("app.api.evaluation_router.celery_app")
def test_status_failed(mock_celery):
    mock_result = MagicMock()
    mock_result.state = "FAILURE"
    mock_result.result = None
    mock_celery.AsyncResult.return_value = mock_result

    resp = client.get(
        f"/api/evaluation/status/fail-id",
        headers={"x-internal-secret": SECRET},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "FAILURE"
