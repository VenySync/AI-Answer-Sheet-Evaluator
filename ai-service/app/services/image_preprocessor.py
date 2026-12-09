"""
Image Preprocessor — Phase 5

Applies deskewing and adaptive thresholding to answer sheet page images
before OCR to improve recognition accuracy on handwritten content.

Preserves the original uploaded file — all processing operates on
in-memory buffers, never the source file on disk.

opencv-python-headless is imported lazily so the module can be loaded
(and tested with mocks) even if cv2 is not installed.
"""
from __future__ import annotations

import logging
from typing import Optional

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)

# ─── Constants ────────────────────────────────────────────────────────────────

ADAPTIVE_BLOCK_SIZE = 11
ADAPTIVE_C = 2


# ─── Lazy cv2 import ──────────────────────────────────────────────────────────

def _get_cv2():
    """
    Lazily import cv2 so the module loads cleanly even when
    opencv-python-headless is not installed (e.g. during tests).
    Raises ImportError with a helpful message if cv2 is unavailable.
    """
    try:
        import cv2
        return cv2
    except ImportError:
        raise ImportError(
            "opencv-python-headless is required for image preprocessing. "
            "Install it with: pip install opencv-python-headless"
        )


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _pil_to_cv2(image: Image.Image):
    """Convert PIL Image (RGB) to OpenCV BGR array."""
    cv2 = _get_cv2()
    return cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2BGR)


def _cv2_to_pil(array) -> Image.Image:
    """Convert OpenCV BGR array to PIL Image (RGB)."""
    cv2 = _get_cv2()
    return Image.fromarray(cv2.cvtColor(array, cv2.COLOR_BGR2RGB))


# ─── Deskew ───────────────────────────────────────────────────────────────────

def deskew(image: Image.Image) -> Image.Image:
    """
    Detect and correct skew in a scanned/photographed answer sheet page.

    Uses the Hough line transform to estimate the dominant text angle,
    then rotates the image to correct it. Rotation is bounded to ±20°
    to avoid flipping upside-down pages.

    Returns the deskewed PIL Image (original is not modified).
    """
    cv2 = _get_cv2()
    try:
        img_cv = _pil_to_cv2(image)
        gray = cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
        gray_inv = cv2.bitwise_not(gray)
        _, binary = cv2.threshold(gray_inv, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)

        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (30, 1))
        dilated = cv2.dilate(binary, kernel, iterations=2)

        coords = np.column_stack(np.where(dilated > 0))
        if coords.shape[0] < 10:
            logger.debug("Not enough text pixels for deskew; returning original.")
            return image

        angle = cv2.minAreaRect(coords)[-1]
        if angle < -45:
            angle = 90 + angle

        if abs(angle) > 20:
            logger.debug("Deskew angle %.1f° too large (>20°); skipping.", angle)
            return image

        if abs(angle) < 0.5:
            return image

        h, w = img_cv.shape[:2]
        center = (w // 2, h // 2)
        rotation_matrix = cv2.getRotationMatrix2D(center, angle, 1.0)
        rotated = cv2.warpAffine(
            img_cv, rotation_matrix, (w, h),
            flags=cv2.INTER_CUBIC,
            borderMode=cv2.BORDER_REPLICATE,
        )
        logger.debug("Deskewed by %.2f°", angle)
        return _cv2_to_pil(rotated)

    except ImportError:
        raise
    except Exception as exc:
        logger.warning("Deskew failed: %s; returning original image.", exc)
        return image


def threshold(image: Image.Image) -> Image.Image:
    """
    Apply adaptive Gaussian thresholding to improve OCR on handwritten text.

    Returns a binary (0/255) PIL Image in RGB mode.
    The original image is not modified.
    """
    cv2 = _get_cv2()
    try:
        img_cv = _pil_to_cv2(image)
        gray = cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
        denoised = cv2.medianBlur(gray, 3)
        binary = cv2.adaptiveThreshold(
            denoised,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            ADAPTIVE_BLOCK_SIZE,
            ADAPTIVE_C,
        )
        return Image.fromarray(binary).convert("RGB")

    except ImportError:
        raise
    except Exception as exc:
        logger.warning("Thresholding failed: %s; returning original image.", exc)
        return image


def preprocess(image: Image.Image, deskew_enabled: bool = True) -> Image.Image:
    """
    Full preprocessing pipeline for one answer sheet page.

    Steps:
      1. Deskew (if enabled)
      2. Adaptive threshold

    Args:
        image:           PIL Image of one page (any mode; will be normalised).
        deskew_enabled:  Set False for images that are already well-aligned.

    Returns:
        Preprocessed PIL Image (RGB). The input is not modified.
    """
    img = image.copy()

    if deskew_enabled:
        img = deskew(img)

    img = threshold(img)
    return img
