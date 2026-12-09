"""
Evaluation API Router — Phase 6

Endpoints:
  POST /api/evaluation/process      — Enqueue NLP evaluation for an answer sheet
  GET  /api/evaluation/status/{id}  — Poll the status of a Celery evaluation task
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field, UUID4

from app.config import settings
from app.workers.celery_app import celery_app
from app.workers.evaluation_tasks import evaluate_answer_sheet

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])


# ─── Auth ─────────────────────────────────────────────────────────────────────

def require_internal_secret(
    x_internal_secret: str = Header(..., alias="x-internal-secret"),
) -> None:
    if x_internal_secret != settings.internal_api_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal secret.",
        )


# ─── Schemas ──────────────────────────────────────────────────────────────────

class EvaluationProcessRequest(BaseModel):
    answerSheetId: UUID4 = Field(..., description="UUID of the AnswerSheet to evaluate")
    callbackUrl: str = Field(..., description="Backend URL to POST evaluation results to")
    internalSecret: str = Field(..., description="Shared secret for the callback")


class EvaluationProcessResponse(BaseModel):
    taskId: str
    status: str
    message: str


class EvaluationStatusResponse(BaseModel):
    taskId: str
    status: str
    result: Optional[dict] = None


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.post(
    "/process",
    response_model=EvaluationProcessResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(require_internal_secret)],
    summary="Enqueue NLP evaluation for an answer sheet",
)
async def enqueue_evaluation(
    payload: EvaluationProcessRequest,
) -> EvaluationProcessResponse:
    """
    Accepts an evaluation job and enqueues it in Celery.
    Returns immediately with the task ID.
    The backend is notified of completion via callbackUrl.
    """
    task = evaluate_answer_sheet.apply_async(
        kwargs={
            "answer_sheet_id": str(payload.answerSheetId),
            "callback_url": payload.callbackUrl,
            "internal_secret": payload.internalSecret,
        },
    )

    logger.info("Evaluation job enqueued: sheet=%s task=%s", payload.answerSheetId, task.id)

    return EvaluationProcessResponse(
        taskId=task.id,
        status="QUEUED",
        message=f"Evaluation job enqueued for answer sheet {payload.answerSheetId}.",
    )


@router.get(
    "/status/{task_id}",
    response_model=EvaluationStatusResponse,
    dependencies=[Depends(require_internal_secret)],
    summary="Poll the status of an evaluation task",
)
async def get_task_status(task_id: str) -> EvaluationStatusResponse:
    task_result = celery_app.AsyncResult(task_id)
    result = None
    if task_result.state == "SUCCESS":
        result = task_result.result if isinstance(task_result.result, dict) else None

    return EvaluationStatusResponse(
        taskId=task_id,
        status=task_result.state,
        result=result,
    )
