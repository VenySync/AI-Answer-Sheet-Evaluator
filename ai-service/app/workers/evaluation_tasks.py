"""
NLP Evaluation Celery Task — Phase 6

Fetches OCR results for an answer sheet from the backend, retrieves the
marking scheme criteria, scores each criterion using LaBSE semantic
similarity, and POSTs results back to the backend callback.

Retry policy: 3 attempts, exponential backoff (30s / 60s / 120s).
On permanent failure: callback with status=FAILED.

ALL SCORES ARE PROVISIONAL — teacher approval required before publication.
"""
from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from app.workers.celery_app import celery_app
from app.config import settings
from app.services.nlp_engine import score_question

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
RETRY_BACKOFF = 30
API_TIMEOUT = 30


# ─── Backend API helpers ──────────────────────────────────────────────────────

def _get_answer_sheet_data(
    answer_sheet_id: str,
    backend_url: str,
    internal_secret: str,
) -> Dict[str, Any]:
    """
    Fetch the answer sheet's OCR results and exam details from the backend.
    Uses the internal endpoint (no JWT required, shared secret instead).
    """
    url = f"{backend_url}/api/answer-sheets/{answer_sheet_id}/ocr"
    resp = httpx.get(
        url,
        headers={"x-internal-secret": internal_secret},
        timeout=API_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json().get("data", {})


def _get_marking_scheme(
    exam_id: str,
    backend_url: str,
    internal_secret: str,
) -> List[Dict[str, Any]]:
    """
    Fetch all questions and their marking scheme criteria for an exam.
    Returns a list of question dicts with criteria.
    """
    url = f"{backend_url}/api/exams/{exam_id}"
    resp = httpx.get(
        url,
        headers={"x-internal-secret": internal_secret},
        timeout=API_TIMEOUT,
    )
    resp.raise_for_status()
    exam_data = resp.json().get("data", {}).get("exam", {})
    return exam_data.get("questions", [])


def _callback(
    callback_url: str,
    internal_secret: str,
    answer_sheet_id: str,
    status: str,
    scores: Optional[List[Dict[str, Any]]] = None,
    error_message: Optional[str] = None,
) -> None:
    payload: Dict[str, Any] = {
        "answerSheetId": answer_sheet_id,
        "status": status,
    }
    if scores is not None:
        payload["scores"] = scores
    if error_message:
        payload["errorMessage"] = error_message

    resp = httpx.post(
        callback_url,
        json=payload,
        headers={"x-internal-secret": internal_secret},
        timeout=API_TIMEOUT,
    )
    resp.raise_for_status()
    logger.info(
        "Evaluation callback succeeded for sheet %s: HTTP %d",
        answer_sheet_id, resp.status_code,
    )


# ─── Celery task ──────────────────────────────────────────────────────────────

@celery_app.task(
    bind=True,
    name="evaluation_tasks.evaluate_answer_sheet",
    max_retries=MAX_RETRIES,
    default_retry_delay=RETRY_BACKOFF,
    acks_late=True,
    reject_on_worker_lost=True,
)
def evaluate_answer_sheet(
    self,
    answer_sheet_id: str,
    callback_url: str,
    internal_secret: str,
) -> Dict[str, Any]:
    """
    Main NLP evaluation task.

    Flow:
      1. Fetch OCR results + exam language from backend.
      2. Fetch marking scheme criteria for each question.
      3. Score each criterion with LaBSE cosine similarity.
      4. POST all scores to callback_url.

    Args:
        answer_sheet_id: UUID of the AnswerSheet.
        callback_url:    Backend URL to POST scores to.
        internal_secret: Shared secret for the callback.
    """
    backend_url = settings.backend_url
    logger.info("Evaluation task started: sheet=%s", answer_sheet_id)

    try:
        # ── 1. Load OCR results ───────────────────────────────────────────────
        sheet_data = _get_answer_sheet_data(answer_sheet_id, backend_url, internal_secret)

        exam = sheet_data.get("exam", {})
        exam_id = exam.get("id", "")
        language = exam.get("language", "ENGLISH")

        pages = sheet_data.get("pages", [])
        if not pages:
            logger.warning("No pages found for sheet %s; marking as COMPLETED with 0 scores.", answer_sheet_id)
            _callback(callback_url, internal_secret, answer_sheet_id, "COMPLETED", scores=[])
            return {"status": "COMPLETED", "scores": 0}

        # Collect all OCR text across pages
        all_page_texts = [
            p["ocrResult"]["rawText"]
            for p in pages
            if p.get("ocrResult") and p["ocrResult"].get("rawText")
        ]

        # ── 2. Load marking scheme ────────────────────────────────────────────
        questions = _get_marking_scheme(exam_id, backend_url, internal_secret)
        if not questions:
            logger.warning("No questions found for exam %s; marking as COMPLETED with 0 scores.", exam_id)
            _callback(callback_url, internal_secret, answer_sheet_id, "COMPLETED", scores=[])
            return {"status": "COMPLETED", "scores": 0}

        # ── 3. Score each question's criteria ─────────────────────────────────
        all_scores: List[Dict[str, Any]] = []

        for question in questions:
            question_id = question.get("id", "")
            marking_scheme = question.get("markingScheme")

            if not marking_scheme:
                logger.info("Question %s has no marking scheme; skipping.", question_id)
                continue

            criteria = marking_scheme.get("criteria", [])
            if not criteria:
                logger.info("Question %s marking scheme has no criteria; skipping.", question_id)
                continue

            criterion_scores = score_question(
                student_texts=all_page_texts,
                criteria=criteria,
                language=language,
            )

            for cs in criterion_scores:
                all_scores.append({
                    "questionId": question_id,
                    "criterionId": cs.criterion_id,
                    "studentText": cs.student_text,
                    "referenceText": cs.criterion_text,
                    "similarityScore": cs.similarity_score,
                    "awardedMarks": cs.awarded_marks,
                    "maxMarks": cs.max_marks,
                    "rationale": cs.rationale,
                    "modelUsed": cs.model_used,
                    "processingTimeMs": cs.processing_time_ms,
                    "metadata": cs.metadata,
                })

        # ── 4. Callback ───────────────────────────────────────────────────────
        _callback(
            callback_url=callback_url,
            internal_secret=internal_secret,
            answer_sheet_id=answer_sheet_id,
            status="COMPLETED",
            scores=all_scores,
        )

        logger.info(
            "Evaluation completed: sheet=%s scores=%d", answer_sheet_id, len(all_scores)
        )
        return {"status": "COMPLETED", "scores": len(all_scores)}

    except Exception as exc:
        logger.error(
            "Evaluation error (attempt %d/%d) for %s: %s",
            self.request.retries + 1, MAX_RETRIES + 1, answer_sheet_id, exc,
        )

        if self.request.retries < MAX_RETRIES:
            delay = RETRY_BACKOFF * (2 ** self.request.retries)
            logger.info("Retrying in %ds…", delay)
            raise self.retry(exc=exc, countdown=delay)

        logger.error("Evaluation exhausted all retries for sheet %s.", answer_sheet_id)
        try:
            _callback(
                callback_url=callback_url,
                internal_secret=internal_secret,
                answer_sheet_id=answer_sheet_id,
                status="FAILED",
                error_message=f"Evaluation failed after {MAX_RETRIES + 1} attempts: {exc}",
            )
        except Exception as cb_exc:
            logger.error("Evaluation callback also failed: %s", cb_exc)

        return {"status": "FAILED", "error": str(exc)}
