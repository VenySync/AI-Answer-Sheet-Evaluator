"""
OCR Engine Unit Tests — Phase 5

Tests the language-routing and fallback logic in ocr_engine.run_ocr().
Heavy ML libraries (PaddleOCR, TrOCR, Tesseract) are mocked so the tests
run without installing the full ML stack.

Also tests:
  - Correct engine selection per language
  - Fallback from PaddleOCR to TrOCR on low confidence
  - Graceful handling of import/runtime errors
  - Tamil and Sinhala limitation documentation via log output
"""
import logging
from unittest.mock import MagicMock, patch

import numpy as np
import pytest
from PIL import Image

from app.services.ocr_engine import (
    OcrEngineType,
    OcrPageResult,
    run_ocr,
    PADDLEOCR_FALLBACK_THRESHOLD,
)


# ─── Helpers ─────────────────────────────────────────────────────────────────

def blank_image(w=100, h=100) -> Image.Image:
    """Return a small blank white RGB image for testing."""
    return Image.fromarray(np.ones((h, w, 3), dtype=np.uint8) * 255, "RGB")


def _paddle_result(text: str, conf: float) -> OcrPageResult:
    return OcrPageResult(
        raw_text=text,
        confidence=conf,
        engine=OcrEngineType.PADDLEOCR,
        language_detected="en",
        processing_time_ms=100,
    )


def _trocr_result(text: str, conf: float = 0.75) -> OcrPageResult:
    return OcrPageResult(
        raw_text=text,
        confidence=conf,
        engine=OcrEngineType.TROCR,
        language_detected="en",
        processing_time_ms=200,
    )


def _tesseract_result(text: str, lang_iso: str, conf: float = 0.65) -> OcrPageResult:
    return OcrPageResult(
        raw_text=text,
        confidence=conf,
        engine=OcrEngineType.TESSERACT,
        language_detected=lang_iso,
        processing_time_ms=80,
    )


# ─── English: PaddleOCR primary ──────────────────────────────────────────────

@patch("app.services.ocr_engine._run_paddleocr")
def test_english_uses_paddleocr_when_confident(mock_paddle):
    """High-confidence PaddleOCR result is returned directly for ENGLISH."""
    mock_paddle.return_value = _paddle_result("Hello World", 0.9)
    result = run_ocr(blank_image(), "ENGLISH")
    assert result.engine == OcrEngineType.PADDLEOCR
    assert result.raw_text == "Hello World"
    assert result.confidence == 0.9
    mock_paddle.assert_called_once()


@patch("app.services.ocr_engine._run_trocr")
@patch("app.services.ocr_engine._run_paddleocr")
def test_english_falls_back_to_trocr_on_low_confidence(mock_paddle, mock_trocr):
    """When PaddleOCR confidence < threshold, TrOCR is tried as fallback."""
    low_conf = PADDLEOCR_FALLBACK_THRESHOLD - 0.1
    mock_paddle.return_value = _paddle_result("garbled text", low_conf)
    mock_trocr.return_value = _trocr_result("clean text", 0.8)

    result = run_ocr(blank_image(), "ENGLISH")
    assert result.engine == OcrEngineType.TROCR
    assert result.raw_text == "clean text"
    mock_trocr.assert_called_once()


@patch("app.services.ocr_engine._run_trocr")
@patch("app.services.ocr_engine._run_paddleocr")
def test_english_keeps_paddle_if_trocr_worse(mock_paddle, mock_trocr):
    """If TrOCR confidence is lower than PaddleOCR, keep PaddleOCR result."""
    low_conf = PADDLEOCR_FALLBACK_THRESHOLD - 0.1
    mock_paddle.return_value = _paddle_result("paddle text", low_conf)
    mock_trocr.return_value = _trocr_result("worse text", low_conf - 0.05)

    result = run_ocr(blank_image(), "ENGLISH")
    assert result.engine == OcrEngineType.PADDLEOCR
    assert result.raw_text == "paddle text"


@patch("app.services.ocr_engine._run_tesseract")
@patch("app.services.ocr_engine._run_paddleocr", side_effect=ImportError("paddleocr not installed"))
def test_english_falls_back_to_tesseract_on_import_error(mock_paddle, mock_tess):
    """If PaddleOCR is not installed, fall back to Tesseract for English."""
    mock_tess.return_value = _tesseract_result("tesseract text", "en")
    result = run_ocr(blank_image(), "ENGLISH")
    assert result.engine == OcrEngineType.TESSERACT
    mock_tess.assert_called_once_with(mock_tess.call_args[0][0], lang="eng")


@patch("app.services.ocr_engine._run_tesseract")
@patch("app.services.ocr_engine._run_paddleocr", side_effect=RuntimeError("CUDA not found"))
def test_english_falls_back_to_tesseract_on_runtime_error(mock_paddle, mock_tess):
    """Runtime errors in PaddleOCR trigger Tesseract fallback."""
    mock_tess.return_value = _tesseract_result("fallback text", "en")
    result = run_ocr(blank_image(), "ENGLISH")
    assert result.engine == OcrEngineType.TESSERACT


# ─── Tamil ────────────────────────────────────────────────────────────────────

@patch("app.services.ocr_engine._run_tesseract")
def test_tamil_uses_tesseract(mock_tess, caplog):
    """Tamil uses Tesseract with 'tam' lang code."""
    mock_tess.return_value = _tesseract_result("தமிழ் உரை", "ta", conf=0.45)

    with caplog.at_level(logging.INFO, logger="app.services.ocr_engine"):
        result = run_ocr(blank_image(), "TAMIL")

    assert result.engine == OcrEngineType.TESSERACT
    assert result.language_detected == "ta"
    mock_tess.assert_called_once_with(mock_tess.call_args[0][0], lang="tam")
    # Verify the limitation warning is logged
    assert "Tamil" in caplog.text
    assert "limited" in caplog.text.lower()


@patch("app.services.ocr_engine._run_tesseract", side_effect=Exception("Tesseract binary not found"))
def test_tamil_returns_empty_on_failure(mock_tess):
    """If Tesseract fails for Tamil, return empty result (no crash)."""
    result = run_ocr(blank_image(), "TAMIL")
    assert result.raw_text == ""
    assert result.confidence == 0.0
    assert result.language_detected == "ta"
    assert "error" in result.metadata


# ─── Sinhala ──────────────────────────────────────────────────────────────────

@patch("app.services.ocr_engine._run_tesseract")
def test_sinhala_uses_tesseract(mock_tess, caplog):
    """Sinhala uses Tesseract with 'sin' lang code."""
    mock_tess.return_value = _tesseract_result("සිංහල", "si", conf=0.42)

    with caplog.at_level(logging.INFO, logger="app.services.ocr_engine"):
        result = run_ocr(blank_image(), "SINHALA")

    assert result.engine == OcrEngineType.TESSERACT
    assert result.language_detected == "si"
    mock_tess.assert_called_once_with(mock_tess.call_args[0][0], lang="sin")
    assert "Sinhala" in caplog.text
    assert "limited" in caplog.text.lower()


@patch("app.services.ocr_engine._run_tesseract", side_effect=Exception("sin tessdata not found"))
def test_sinhala_returns_empty_on_failure(mock_tess):
    """If Tesseract fails for Sinhala, return empty result (no crash)."""
    result = run_ocr(blank_image(), "SINHALA")
    assert result.raw_text == ""
    assert result.confidence == 0.0
    assert result.language_detected == "si"


# ─── Unknown language ─────────────────────────────────────────────────────────

@patch("app.services.ocr_engine._run_paddleocr")
def test_unknown_language_defaults_to_english(mock_paddle, caplog):
    """An unrecognised language string defaults to English with a warning."""
    mock_paddle.return_value = _paddle_result("some text", 0.8)
    with caplog.at_level(logging.WARNING, logger="app.services.ocr_engine"):
        result = run_ocr(blank_image(), "KLINGON")
    assert result.engine == OcrEngineType.PADDLEOCR
    assert "KLINGON" in caplog.text


# ─── Case insensitivity ───────────────────────────────────────────────────────

@patch("app.services.ocr_engine._run_paddleocr")
def test_language_is_case_insensitive(mock_paddle):
    """Language matching is case-insensitive (english / English / ENGLISH all work)."""
    mock_paddle.return_value = _paddle_result("text", 0.9)
    for lang in ["english", "English", "ENGLISH"]:
        result = run_ocr(blank_image(), lang)
        assert result.engine == OcrEngineType.PADDLEOCR
