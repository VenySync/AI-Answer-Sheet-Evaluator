"""
OCR Celery Task — Phase 5

Processes a single answer sheet:
  1. Load the file from shared storage.
  2. Convert PDF → page images (or use the image directly).
  3. Preprocess each page (deskew + threshold).
  4. Run OCR engine appropriate for the exam language.
  5. Create / update AnswerSheetPage records via backend API.
  6. POST results back to backend via the internal callback endpoint.

Retry policy: 3 attempts with exponential back-off (30s, 120s, 480s).
On permanent failure: callback with status=FAILED.
"""
from __future__ import annotations

import logging
import os
import uuid
from typing import Any, Dict, List, Optional

import httpx

from app.workers.celery_app import celery_app
from app.config import settings
from app.services.pdf_splitter import pdf_to_images, image_bytes_to_pil
from app.services.ocr_engine import run_ocr, OcrEngineType

# Lazy import of preprocess — cv2 may not be installed in all environments.
# The name is defined at module level so tests can mock it via
# patch("app.workers.ocr_tasks.preprocess").
def preprocess(image, deskew_enabled=True):  # type: ignore[misc]
    """Thin wrapper that lazily imports and calls the real preprocess function."""
    from app.services.image_preprocessor import preprocess as _preprocess
    return _preprocess(image, deskew_enabled=deskew_enabled)

logger = logging.getLogger(__name__)

# ─── Constants ────────────────────────────────────────────────────────────────

MAX_RETRIES = 3
RETRY_BACKOFF = 30          # seconds for first retry; doubles each attempt
CALLBACK_TIMEOUT = 15       # seconds for the HTTP callback to backend


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _load_file(storage_key: str) -> bytes:
    """
    Load file bytes from local disk using the storage key (relative path).
    The upload directory is shared between backend and AI service.
    """
    upload_dir = settings.upload_dir.rstrip("/\\")
    full_path = os.path.normpath(os.path.join(upload_dir, storage_key))

    # Path-traversal guard: resolved path must be under upload_dir
    if not full_path.startswith(os.path.normpath(upload_dir)):
        raise ValueError(f"Path traversal detected for storage key: {storage_key!r}")

    if not os.path.isfile(full_path):
        raise FileNotFoundError(f"Answer sheet file not found: {full_path}")

    with open(full_path, "rb") as fh:
        return fh.read()


def _callback(
    callback_url: str,
    internal_secret: str,
    answer_sheet_id: str,
    status: str,
    pages: Optional[List[Dict[str, Any]]] = None,
    error_message: Optional[str] = None,
) -> None:
    """POST OCR results back to the backend callback endpoint."""
    payload: Dict[str, Any] = {
        "answerSheetId": answer_sheet_id,
        "status": status,
    }
    if pages is not None:
        payload["pages"] = pages
    if error_message:
        payload["errorMessage"] = error_message

    try:
        resp = httpx.post(
            callback_url,
            json=payload,
            headers={"x-internal-secret": internal_secret},
            timeout=CALLBACK_TIMEOUT,
        )
        resp.raise_for_status()
        logger.info("OCR callback succeeded for sheet %s: HTTP %d", answer_sheet_id, resp.status_code)
    except Exception as exc:
        logger.error("OCR callback failed for sheet %s: %s", answer_sheet_id, exc)
        raise


def _create_or_get_pages(
    callback_url: str,
    internal_secret: str,
    answer_sheet_id: str,
    page_count: int,
) -> List[str]:
    """
    Create AnswerSheetPage records via the backend API and return their IDs.
    Uses a dedicated internal endpoint to register pages before OCR results arrive.

    Returns a list of page IDs in page-number order.
    """
    # Derive the pages endpoint from the callback URL
    # callback_url = "http://localhost:4000/api/internal/ocr-callback"
    base = callback_url.replace("/ocr-callback", "")
    pages_url = f"{base}/register-pages"

    try:
        resp = httpx.post(
            pages_url,
            json={"answerSheetId": answer_sheet_id, "pageCount": page_count},
            headers={"x-internal-secret": internal_secret},
            timeout=CALLBACK_TIMEOUT,
        )
        resp.raise_for_status()
        return resp.json().get("data", {}).get("pageIds", [])
    except Exception as exc:
        logger.error("Failed to register pages for sheet %s: %s", answer_sheet_id, exc)
        return []


# ─── Celery task ──────────────────────────────────────────────────────────────

@celery_app.task(
    bind=True,
    name="ocr_tasks.process_answer_sheet",
    max_retries=MAX_RETRIES,
    default_retry_delay=RETRY_BACKOFF,
    acks_late=True,          # only ack after task completes (safe on crash)
    reject_on_worker_lost=True,
)
def process_answer_sheet(
    self,
    answer_sheet_id: str,
    storage_key: str,
    mime_type: str,
    page_count: Optional[int],
    language: str,
    callback_url: str,
    internal_secret: str,
) -> Dict[str, Any]:
    """
    Main OCR processing task.

    Args:
        answer_sheet_id: UUID of the AnswerSheet record in the backend DB.
        storage_key:     Relative path to the file within the shared upload dir.
        mime_type:       MIME type of the file (application/pdf, image/*).
        page_count:      Known page count from Phase 4 (may be None for images).
        language:        Exam language (ENGLISH / TAMIL / SINHALA).
        callback_url:    Backend URL to POST results to.
        internal_secret: Shared secret for the callback.

    Returns:
        Dict with 'status' and 'pages' (for logging/monitoring).
    """
    logger.info(
        "OCR task started: sheet=%s lang=%s mime=%s",
        answer_sheet_id, language, mime_type,
    )

    try:
        # ── 1. Load file ──────────────────────────────────────────────────────
        file_bytes = _load_file(storage_key)

        # ── 2. Convert to page images ─────────────────────────────────────────
        if mime_type == "application/pdf":
            page_images = pdf_to_images(file_bytes)
            if not page_images:
                raise RuntimeError("PDF conversion produced no images.")
        else:
            # JPEG or PNG — single page
            page_images = [image_bytes_to_pil(file_bytes)]

        actual_page_count = len(page_images)
        logger.info("Sheet %s: %d page(s) to process.", answer_sheet_id, actual_page_count)

        # ── 3. Register pages with backend ────────────────────────────────────
        page_ids = _create_or_get_pages(
            callback_url, internal_secret, answer_sheet_id, actual_page_count
        )

        # If page registration failed (e.g. older backend), generate placeholder IDs
        # so OCR results can still be reported; backend will skip unknown page IDs
        if not page_ids:
            page_ids = [str(uuid.uuid4()) for _ in range(actual_page_count)]
            logger.warning(
                "Could not register pages for sheet %s; using placeholder IDs.",
                answer_sheet_id,
            )

        # ── 4. Process each page ──────────────────────────────────────────────
        page_results: List[Dict[str, Any]] = []

        for idx, (page_image, page_id) in enumerate(zip(page_images, page_ids)):
            page_num = idx + 1
            logger.info("Processing page %d/%d for sheet %s", page_num, actual_page_count, answer_sheet_id)

            # Preprocess: deskew + threshold
            preprocessed = preprocess(page_image)

            # Run OCR
            ocr_result = run_ocr(preprocessed, language)

            page_results.append({
                "pageId": page_id,
                "rawText": ocr_result.raw_text,
                "confidence": ocr_result.confidence,
                "ocrEngine": ocr_result.engine.value,
                "languageDetected": ocr_result.language_detected,
                "processingTimeMs": ocr_result.processing_time_ms,
                "metadata": ocr_result.metadata,
            })

            logger.info(
                "Page %d done: engine=%s confidence=%.3f time=%dms",
                page_num, ocr_result.engine.value, ocr_result.confidence,
                ocr_result.processing_time_ms,
            )

        # ── 5. Callback: PROCESSED ────────────────────────────────────────────
        _callback(
            callback_url=callback_url,
            internal_secret=internal_secret,
            answer_sheet_id=answer_sheet_id,
            status="PROCESSED",
            pages=page_results,
        )

        logger.info("OCR task completed: sheet=%s pages=%d", answer_sheet_id, len(page_results))
        return {"status": "PROCESSED", "pages": len(page_results)}

    except FileNotFoundError as exc:
        # File missing — permanent failure, don't retry
        logger.error("OCR task permanent failure (file not found) for %s: %s", answer_sheet_id, exc)
        _callback(
            callback_url=callback_url,
            internal_secret=internal_secret,
            answer_sheet_id=answer_sheet_id,
            status="FAILED",
            error_message=str(exc),
        )
        return {"status": "FAILED", "error": str(exc)}

    except Exception as exc:
        logger.error(
            "OCR task error (attempt %d/%d) for %s: %s",
            self.request.retries + 1, MAX_RETRIES + 1, answer_sheet_id, exc,
        )

        if self.request.retries < MAX_RETRIES:
            # Exponential backoff: 30s, 60s, 120s
            delay = RETRY_BACKOFF * (2 ** self.request.retries)
            logger.info("Retrying in %ds (attempt %d)...", delay, self.request.retries + 1)
            raise self.retry(exc=exc, countdown=delay)

        # All retries exhausted — report permanent failure
        logger.error("OCR task exhausted all retries for sheet %s.", answer_sheet_id)
        try:
            _callback(
                callback_url=callback_url,
                internal_secret=internal_secret,
                answer_sheet_id=answer_sheet_id,
                status="FAILED",
                error_message=f"OCR failed after {MAX_RETRIES + 1} attempts: {exc}",
            )
        except Exception as cb_exc:
            logger.error("Callback also failed: %s", cb_exc)

        return {"status": "FAILED", "error": str(exc)}
