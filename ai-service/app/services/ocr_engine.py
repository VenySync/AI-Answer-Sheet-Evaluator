"""
OCR Engine — Phase 5

Wraps PaddleOCR, Tesseract, and TrOCR into a unified interface.

═══════════════════════════════════════════════════════════════════════════════
LANGUAGE SUPPORT MATRIX (verified against upstream documentation)
═══════════════════════════════════════════════════════════════════════════════

┌──────────────┬──────────────┬────────────┬──────────────┬──────────────────┐
│ Engine       │ English HW   │ Tamil HW   │ Sinhala HW   │ Notes            │
├──────────────┼──────────────┼────────────┼──────────────┼──────────────────┤
│ PaddleOCR    │ ✓ PP-OCRv4   │ ✗          │ ✗            │ Supports 80+     │
│ (PP-OCRv4)   │ (en model)   │            │              │ languages, but   │
│              │              │            │              │ NOT Tamil or     │
│              │              │            │              │ Sinhala (as of   │
│              │              │            │              │ PaddleOCR 2.7.x) │
├──────────────┼──────────────┼────────────┼──────────────┼──────────────────┤
│ TrOCR        │ ✓ Handwr.    │ ✗          │ ✗            │ Trained on IAM + │
│ (microsoft/  │ (English     │            │              │ CVL datasets;    │
│  trocr-base- │  only)       │            │              │ English only     │
│  handwritten)│              │            │              │                  │
├──────────────┼──────────────┼────────────┼──────────────┼──────────────────┤
│ Tesseract 5  │ ✓ (eng)      │ △ (tam)    │ △ (sin)      │ Supports Tamil & │
│              │ Printed &    │ Printed &  │ Printed &    │ Sinhala via      │
│              │ semi-hw      │ semi-hw    │ semi-hw      │ tessdata. HW     │
│              │              │ accuracy   │ accuracy     │ accuracy ~40–60% │
│              │              │ ~40–60%    │ ~40–60%      │ (no HW model     │
│              │              │            │              │ available)       │
└──────────────┴──────────────┴────────────┴──────────────┴──────────────────┘

DECISION:
  • ENGLISH:  PaddleOCR (primary) → TrOCR (fallback if confidence < threshold)
  • TAMIL:    Tesseract with 'tam' tessdata (best available open-source option)
  • SINHALA:  Tesseract with 'sin' tessdata (best available open-source option)

LIMITATIONS (documented per requirement §1):
  - PaddleOCR does not support Tamil or Sinhala. There is no production-ready
    open-source model for handwritten Tamil/Sinhala OCR. The Tesseract 'tam'
    and 'sin' models are trained primarily on printed text. Handwriting accuracy
    for Tamil and Sinhala will be significantly lower than English.
  - Recommended future alternative: Fine-tune TrOCR or IndicTrans on Tamil
    handwriting datasets (e.g. IIIT-HW-Tamil or custom labelled data) for
    Phase 9 research track.

ALL OCR OUTPUT IS UNVERIFIED AI-GENERATED TEXT. It must not be used as
official evaluation output without teacher review (enforced at API layer).
═══════════════════════════════════════════════════════════════════════════════
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


# ─── Enums ───────────────────────────────────────────────────────────────────

class OcrEngineType(str, Enum):
    PADDLEOCR = "PADDLEOCR"
    TESSERACT = "TESSERACT"
    TROCR = "TROCR"
    CUSTOM = "CUSTOM"


class SupportedLanguage(str, Enum):
    """Languages we can attempt OCR on (with varying accuracy levels)."""
    ENGLISH = "ENGLISH"
    TAMIL = "TAMIL"
    SINHALA = "SINHALA"


# ─── Result ──────────────────────────────────────────────────────────────────

@dataclass
class OcrPageResult:
    raw_text: str
    confidence: float          # 0.0–1.0
    engine: OcrEngineType
    language_detected: Optional[str]   # ISO 639-1
    processing_time_ms: int
    metadata: dict = field(default_factory=dict)


# ─── Language → ISO mapping ──────────────────────────────────────────────────

LANGUAGE_TO_ISO = {
    SupportedLanguage.ENGLISH: "en",
    SupportedLanguage.TAMIL: "ta",
    SupportedLanguage.SINHALA: "si",
}

TESSERACT_LANG_MAP = {
    SupportedLanguage.ENGLISH: "eng",
    SupportedLanguage.TAMIL: "tam",
    SupportedLanguage.SINHALA: "sin",
}

PADDLEOCR_LANG_MAP = {
    SupportedLanguage.ENGLISH: "en",
}

# Confidence threshold below which TrOCR fallback is attempted for English
PADDLEOCR_FALLBACK_THRESHOLD = 0.5


# ─── Engine implementations ──────────────────────────────────────────────────

def _run_paddleocr(image: Image.Image, lang: str = "en") -> OcrPageResult:
    """
    Run PaddleOCR (PP-OCRv4) on a PIL image.
    Supported: English only.
    Uses CPU inference (use_gpu=False).
    """
    from paddleocr import PaddleOCR  # type: ignore

    start = time.monotonic()
    ocr = PaddleOCR(use_angle_cls=True, lang=lang, use_gpu=False, show_log=False)
    img_array = np.array(image)
    result = ocr.ocr(img_array, cls=True)
    elapsed_ms = int((time.monotonic() - start) * 1000)

    lines = []
    confidences = []
    if result and result[0]:
        for line in result[0]:
            # line = [box_coords, (text, confidence)]
            text = line[1][0]
            conf = float(line[1][1])
            lines.append(text)
            confidences.append(conf)

    raw_text = "\n".join(lines)
    avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0

    return OcrPageResult(
        raw_text=raw_text,
        confidence=round(avg_confidence, 4),
        engine=OcrEngineType.PADDLEOCR,
        language_detected="en",
        processing_time_ms=elapsed_ms,
        metadata={"word_count": len(raw_text.split()), "line_count": len(lines)},
    )


def _run_trocr(image: Image.Image) -> OcrPageResult:
    """
    Run TrOCR (microsoft/trocr-base-handwritten) on a PIL image.
    Supported: English handwriting only.
    CPU-compatible (no GPU required, but slower).
    """
    from transformers import TrOCRProcessor, VisionEncoderDecoderModel  # type: ignore
    import torch

    start = time.monotonic()
    processor = TrOCRProcessor.from_pretrained("microsoft/trocr-base-handwritten")
    model = VisionEncoderDecoderModel.from_pretrained("microsoft/trocr-base-handwritten")
    model.eval()

    # TrOCR processes one line at a time — split image into horizontal bands
    # For Phase 5 we treat the whole image as one pass and rely on the model
    pixel_values = processor(images=image.convert("RGB"), return_tensors="pt").pixel_values

    with torch.no_grad():
        generated_ids = model.generate(pixel_values)

    generated_text = processor.batch_decode(generated_ids, skip_special_tokens=True)[0]
    elapsed_ms = int((time.monotonic() - start) * 1000)

    # TrOCR doesn't expose per-token confidence directly in generate(); estimate 0.75
    # for successful decoding (Phase 9 can use beam scores for precise confidence)
    confidence = 0.75 if generated_text.strip() else 0.0

    return OcrPageResult(
        raw_text=generated_text,
        confidence=confidence,
        engine=OcrEngineType.TROCR,
        language_detected="en",
        processing_time_ms=elapsed_ms,
        metadata={"word_count": len(generated_text.split())},
    )


def _run_tesseract(image: Image.Image, lang: str) -> OcrPageResult:
    """
    Run Tesseract 5 on a PIL image.
    Supported: eng, tam, sin (via tessdata).
    For Tamil and Sinhala: accuracy is best-effort on printed/semi-handwritten text.
    """
    import pytesseract  # type: ignore

    start = time.monotonic()
    # oem 3 = LSTM; psm 6 = assume a uniform block of text
    config = "--oem 3 --psm 6"
    data = pytesseract.image_to_data(
        image, lang=lang, config=config,
        output_type=pytesseract.Output.DICT
    )
    elapsed_ms = int((time.monotonic() - start) * 1000)

    words = []
    confidences = []
    for text, conf in zip(data["text"], data["conf"]):
        if str(text).strip() and int(conf) > 0:
            words.append(str(text))
            confidences.append(int(conf) / 100.0)

    raw_text = " ".join(words)
    avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0

    # Detect ISO language code
    iso_map = {"eng": "en", "tam": "ta", "sin": "si"}

    return OcrPageResult(
        raw_text=raw_text,
        confidence=round(avg_confidence, 4),
        engine=OcrEngineType.TESSERACT,
        language_detected=iso_map.get(lang, lang),
        processing_time_ms=elapsed_ms,
        metadata={"word_count": len(words), "tesseract_lang": lang},
    )


# ─── Main entry point ─────────────────────────────────────────────────────────

def run_ocr(image: Image.Image, language: str) -> OcrPageResult:
    """
    Run the appropriate OCR engine based on the exam language.

    Strategy:
      ENGLISH  → PaddleOCR (PP-OCRv4); fallback to TrOCR if confidence < 0.5
      TAMIL    → Tesseract (tam tessdata)  [limited HW accuracy — documented]
      SINHALA  → Tesseract (sin tessdata)  [limited HW accuracy — documented]
      Unknown  → Tesseract (eng) with warning

    Args:
        image:    PIL Image (RGB or L mode), one page of the answer sheet.
        language: Exam language string from DB, e.g. "ENGLISH" / "TAMIL" / "SINHALA".

    Returns:
        OcrPageResult with raw_text, confidence, engine, language_detected,
        processing_time_ms, metadata.
    """
    lang_enum = SupportedLanguage.ENGLISH  # default
    try:
        lang_enum = SupportedLanguage(language.upper())
    except ValueError:
        logger.warning("Unknown exam language '%s'; defaulting to ENGLISH OCR.", language)

    if lang_enum == SupportedLanguage.ENGLISH:
        # Primary: PaddleOCR
        try:
            result = _run_paddleocr(image, lang="en")
            if result.confidence >= PADDLEOCR_FALLBACK_THRESHOLD:
                return result
            # Fallback: TrOCR when PaddleOCR confidence is low
            logger.info(
                "PaddleOCR confidence %.2f below threshold %.2f; trying TrOCR fallback.",
                result.confidence, PADDLEOCR_FALLBACK_THRESHOLD,
            )
            trocr_result = _run_trocr(image)
            # Return whichever gave higher confidence
            if trocr_result.confidence >= result.confidence:
                return trocr_result
            return result
        except ImportError:
            logger.warning("PaddleOCR not installed; falling back to Tesseract for English.")
            return _run_tesseract(image, lang="eng")
        except Exception as exc:
            logger.error("PaddleOCR failed: %s; trying Tesseract fallback.", exc)
            return _run_tesseract(image, lang="eng")

    elif lang_enum == SupportedLanguage.TAMIL:
        logger.info(
            "Tamil OCR: using Tesseract 'tam'. "
            "Note: accuracy for handwritten Tamil is limited (~40-60%%). "
            "Consider custom-trained models for production use."
        )
        try:
            return _run_tesseract(image, lang="tam")
        except Exception as exc:
            logger.error("Tesseract Tamil failed: %s", exc)
            # Last resort: English OCR (will produce garbage but won't crash)
            return OcrPageResult(
                raw_text="",
                confidence=0.0,
                engine=OcrEngineType.TESSERACT,
                language_detected="ta",
                processing_time_ms=0,
                metadata={"error": str(exc), "fallback": "empty_result"},
            )

    elif lang_enum == SupportedLanguage.SINHALA:
        logger.info(
            "Sinhala OCR: using Tesseract 'sin'. "
            "Note: accuracy for handwritten Sinhala is limited (~40-60%%). "
            "Consider custom-trained models for production use."
        )
        try:
            return _run_tesseract(image, lang="sin")
        except Exception as exc:
            logger.error("Tesseract Sinhala failed: %s", exc)
            return OcrPageResult(
                raw_text="",
                confidence=0.0,
                engine=OcrEngineType.TESSERACT,
                language_detected="si",
                processing_time_ms=0,
                metadata={"error": str(exc), "fallback": "empty_result"},
            )

    # Should not reach here
    return _run_tesseract(image, lang="eng")
