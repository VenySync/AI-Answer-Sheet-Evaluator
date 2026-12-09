"""
OCR API Router — Phase 5

Endpoints:
  POST /api/ocr/process       — Enqueue an OCR job for a submitted answer sheet
  GET  /api/ocr/status/{id}   — Poll the status of a Celery OCR task
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field, UUID4

from app.config import settings
from app.workers.celery_app import celery_app
# Module-level import so patch("app.api.ocr_router.process_answer_sheet") works in tests
from app.workers.ocr_tasks import process_answer_sheet  # noqa: E402

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/ocr", tags=["ocr"])


# ─── Auth dependency ──────────────────────────────────────────────────────────

def require_internal_secret(
    x_internal_secret: str = Header(..., alias="x-internal-secret"),
) -> None:
    """Reject requests whose x-internal-secret header does not match config."""
    if x_internal_secret != settings.internal_api_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal secret.",
        )


# ─── Schemas ──────────────────────────────────────────────────────────────────

class OcrProcessRequest(BaseModel):
    answerSheetId: UUID4 = Field(..., description="Backend DB UUID of the AnswerSheet")
    storageKey: str = Field(..., min_length=1, description="Relative path within the shared upload dir")
    mimeType: str = Field(..., description="MIME type: application/pdf or image/*")
    pageCount: Optional[int] = Field(None, description="Known page count (may be null for images)")
    language: str = Field("ENGLISH", description="Exam language: ENGLISH / TAMIL / SINHALA")
    callbackUrl: str = Field(..., description="Backend URL to POST results to")
    internalSecret: str = Field(..., description="Shared secret for the callback")


class OcrProcessResponse(BaseModel):
    taskId: str
    status: str
    message: str


class OcrStatusResponse(BaseModel):
    taskId: str
    status: str         # PENDING | STARTED | SUCCESS | FAILURE | RETRY | REVOKED
    result: Optional[dict] = None


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.post(
    "/process",
    response_model=OcrProcessResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(require_internal_secret)],
    summary="Enqueue OCR processing for an answer sheet",
)
async def enqueue_ocr(payload: OcrProcessRequest) -> OcrProcessResponse:
    """
    Accepts an answer sheet job and enqueues it in Celery for background OCR.
    Returns immediately with the Celery task ID.
    The backend is notified of completion via callbackUrl.
    """
    task = process_answer_sheet.apply_async(
        kwargs={
            "answer_sheet_id": str(payload.answerSheetId),
            "storage_key": payload.storageKey,
            "mime_type": payload.mimeType,
            "page_count": payload.pageCount,
            "language": payload.language,
            "callback_url": payload.callbackUrl,
            "internal_secret": payload.internalSecret,
        },
    )

    logger.info(
        "OCR job enqueued: sheet=%s task=%s lang=%s",
        payload.answerSheetId, task.id, payload.language,
    )

    return OcrProcessResponse(
        taskId=task.id,
        status="QUEUED",
        message=f"OCR job enqueued for answer sheet {payload.answerSheetId}.",
    )


@router.get(
    "/status/{task_id}",
    response_model=OcrStatusResponse,
    dependencies=[Depends(require_internal_secret)],
    summary="Poll the status of an OCR Celery task",
)
async def get_task_status(task_id: str) -> OcrStatusResponse:
    """
    Returns the current state of a Celery task by its ID.
    Useful for debugging; the backend is normally notified via callback.
    """
    task_result = celery_app.AsyncResult(task_id)
    result = None
    if task_result.state == "SUCCESS":
        result = task_result.result if isinstance(task_result.result, dict) else None

    return OcrStatusResponse(
        taskId=task_id,
        status=task_result.state,
        result=result,
    )
