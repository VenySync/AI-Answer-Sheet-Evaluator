"""
OCR Celery Task Tests — Phase 5

Tests process_answer_sheet task logic with:
  - File loading mocked (no real filesystem)
  - OCR engine mocked (no real PaddleOCR/Tesseract)
  - HTTP callback mocked (no real backend)

We call task.run(**kwargs) for normal tests (no self needed).
For retry tests, we patch the task's internal retry mechanism.

Covers:
  - Successful processing (English / Tamil / Sinhala)
  - PDF multi-page handling
  - Image single-page handling
  - Failure callback on FileNotFoundError
  - Retry on transient errors
  - Callback after all retries exhausted
"""
import uuid
from unittest.mock import MagicMock, patch

import pytest
from PIL import Image
import numpy as np
from celery.exceptions import Retry

from app.workers.ocr_tasks import process_answer_sheet, MAX_RETRIES

SHEET_ID = str(uuid.uuid4())
STORAGE_KEY = f"2026/{SHEET_ID}/sheet.png"
CALLBACK_URL = "http://localhost:4000/api/internal/ocr-callback"
SECRET = "test-secret"


def blank_image() -> Image.Image:
    return Image.fromarray(np.ones((100, 100, 3), dtype=np.uint8) * 255, "RGB")


def make_ocr_result(text="Hello", conf=0.9, engine="PADDLEOCR", lang="en", ms=100):
    from app.services.ocr_engine import OcrPageResult, OcrEngineType
    return OcrPageResult(
        raw_text=text,
        confidence=conf,
        engine=OcrEngineType(engine),
        language_detected=lang,
        processing_time_ms=ms,
    )


def default_kwargs(**overrides):
    base = dict(
        answer_sheet_id=SHEET_ID,
        storage_key=STORAGE_KEY,
        mime_type="image/png",
        page_count=1,
        language="ENGLISH",
        callback_url=CALLBACK_URL,
        internal_secret=SECRET,
    )
    base.update(overrides)
    return base


# ─── Successful PNG processing ────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr")
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.image_bytes_to_pil")
@patch("app.workers.ocr_tasks._load_file")
def test_successful_png_processing(
    mock_load, mock_pil, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """PNG file is processed as a single page; callback called with PROCESSED."""
    page_id = str(uuid.uuid4())
    mock_load.return_value = b"fake-png-bytes"
    mock_pil.return_value = blank_image()
    mock_pre.return_value = blank_image()
    mock_ocr.return_value = make_ocr_result("Sample answer text", conf=0.88)
    mock_pages.return_value = [page_id]

    result = process_answer_sheet.run(**default_kwargs())

    assert result["status"] == "PROCESSED"
    assert result["pages"] == 1

    mock_cb.assert_called_once()
    cb_kwargs = mock_cb.call_args[1]
    assert cb_kwargs["status"] == "PROCESSED"
    assert len(cb_kwargs["pages"]) == 1
    assert cb_kwargs["pages"][0]["rawText"] == "Sample answer text"
    assert cb_kwargs["pages"][0]["ocrEngine"] == "PADDLEOCR"


# ─── PDF multi-page ───────────────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr")
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.pdf_to_images")
@patch("app.workers.ocr_tasks._load_file")
def test_successful_pdf_multi_page(
    mock_load, mock_pdf, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """PDF with 3 pages produces 3 OcrResult entries in the callback."""
    page_ids = [str(uuid.uuid4()) for _ in range(3)]
    mock_load.return_value = b"%PDF-1.4 fake"
    mock_pdf.return_value = [blank_image(), blank_image(), blank_image()]
    mock_pre.return_value = blank_image()
    mock_ocr.return_value = make_ocr_result("Page content", conf=0.85)
    mock_pages.return_value = page_ids

    result = process_answer_sheet.run(**default_kwargs(
        mime_type="application/pdf",
        page_count=3,
        storage_key="2026/exam/sheet.pdf",
    ))

    assert result["status"] == "PROCESSED"
    assert result["pages"] == 3
    cb_kwargs = mock_cb.call_args[1]
    assert len(cb_kwargs["pages"]) == 3


# ─── Tamil language ───────────────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr")
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.image_bytes_to_pil")
@patch("app.workers.ocr_tasks._load_file")
def test_tamil_language_uses_correct_engine(
    mock_load, mock_pil, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """Tamil language is passed to run_ocr; Tesseract result is recorded."""
    mock_load.return_value = b"fake-png"
    mock_pil.return_value = blank_image()
    mock_pre.return_value = blank_image()
    mock_ocr.return_value = make_ocr_result(
        "தமிழ் உரை", conf=0.52, engine="TESSERACT", lang="ta"
    )
    mock_pages.return_value = [str(uuid.uuid4())]

    result = process_answer_sheet.run(**default_kwargs(language="TAMIL"))

    assert result["status"] == "PROCESSED"
    mock_ocr.assert_called_once()
    assert mock_ocr.call_args[0][1] == "TAMIL"

    cb_kwargs = mock_cb.call_args[1]
    assert cb_kwargs["pages"][0]["ocrEngine"] == "TESSERACT"
    assert cb_kwargs["pages"][0]["languageDetected"] == "ta"


# ─── Sinhala language ─────────────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr")
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.image_bytes_to_pil")
@patch("app.workers.ocr_tasks._load_file")
def test_sinhala_language_uses_correct_engine(
    mock_load, mock_pil, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """Sinhala language is passed to run_ocr; result is recorded."""
    mock_load.return_value = b"fake-png"
    mock_pil.return_value = blank_image()
    mock_pre.return_value = blank_image()
    mock_ocr.return_value = make_ocr_result(
        "සිංහල", conf=0.48, engine="TESSERACT", lang="si"
    )
    mock_pages.return_value = [str(uuid.uuid4())]

    result = process_answer_sheet.run(**default_kwargs(language="SINHALA"))

    assert result["status"] == "PROCESSED"
    assert mock_ocr.call_args[0][1] == "SINHALA"
    cb_kwargs = mock_cb.call_args[1]
    assert cb_kwargs["pages"][0]["languageDetected"] == "si"


# ─── File not found ───────────────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._load_file", side_effect=FileNotFoundError("file missing"))
def test_file_not_found_calls_failed_callback(mock_load, mock_cb):
    """FileNotFoundError → FAILED callback, no retry."""
    result = process_answer_sheet.run(**default_kwargs(storage_key="missing/file.png"))

    assert result["status"] == "FAILED"
    mock_cb.assert_called_once()
    cb_kwargs = mock_cb.call_args[1]
    assert cb_kwargs["status"] == "FAILED"
    assert "file missing" in cb_kwargs["error_message"]


# ─── Retry behaviour ──────────────────────────────────────────────────────────

@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr", side_effect=RuntimeError("transient error"))
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.image_bytes_to_pil")
@patch("app.workers.ocr_tasks._load_file")
def test_retry_on_transient_error(
    mock_load, mock_pil, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """
    Transient errors trigger self.retry(); no failure callback on first attempt.
    Uses push_request to set retries=0 and patches task.retry to raise Retry.
    """
    mock_load.return_value = b"fake-bytes"
    mock_pil.return_value = blank_image()
    mock_pre.return_value = blank_image()
    mock_pages.return_value = [str(uuid.uuid4())]

    # Push a fake request context with retries=0 so the task sees it
    process_answer_sheet.push_request(retries=0)
    try:
        with patch.object(
            process_answer_sheet._get_current_object(),
            "retry",
            side_effect=Retry(),
        ) as mock_retry_method:
            with pytest.raises(Retry):
                process_answer_sheet.run(**default_kwargs())

            mock_cb.assert_not_called()
            mock_retry_method.assert_called_once()
    finally:
        process_answer_sheet.pop_request()


@patch("app.workers.ocr_tasks._callback")
@patch("app.workers.ocr_tasks._create_or_get_pages")
@patch("app.workers.ocr_tasks.run_ocr", side_effect=RuntimeError("persistent error"))
@patch("app.workers.ocr_tasks.preprocess")
@patch("app.workers.ocr_tasks.image_bytes_to_pil")
@patch("app.workers.ocr_tasks._load_file")
def test_failed_callback_after_all_retries_exhausted(
    mock_load, mock_pil, mock_pre, mock_ocr, mock_pages, mock_cb
):
    """When retries are exhausted (request.retries >= MAX_RETRIES), FAILED callback is sent."""
    mock_load.return_value = b"fake-bytes"
    mock_pil.return_value = blank_image()
    mock_pre.return_value = blank_image()
    mock_pages.return_value = [str(uuid.uuid4())]

    # Patch the task's request to report retries = MAX_RETRIES
    # so the `self.request.retries < MAX_RETRIES` branch is skipped
    with patch.object(
        process_answer_sheet._get_current_object(),
        "retry",
        return_value=None,
    ):
        # Temporarily set retries to MAX so retry path is not taken
        orig_push = process_answer_sheet.push_request
        process_answer_sheet.push_request(retries=MAX_RETRIES)
        try:
            result = process_answer_sheet.run(**default_kwargs())
        finally:
            process_answer_sheet.pop_request()

    assert result["status"] == "FAILED"
    mock_cb.assert_called_once()
    assert mock_cb.call_args[1]["status"] == "FAILED"
