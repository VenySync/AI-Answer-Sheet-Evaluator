"""
PDF Splitter — Phase 5

Converts a PDF file (bytes) into a list of per-page PIL Images using
pdf2image (which wraps Poppler's pdftoppm / pdftocairo).

The original uploaded file is NEVER modified.
All processing happens on in-memory buffers.
"""
from __future__ import annotations

import io
import logging
import os
from typing import List

from PIL import Image

logger = logging.getLogger(__name__)

# DPI for rasterisation — 200 DPI is a good balance between quality and speed
# for handwritten answer sheets. Increase to 300 for higher accuracy.
RASTER_DPI = int(os.getenv("PDF_RASTER_DPI", "200"))

# Module-level import so patch("app.services.pdf_splitter.convert_from_bytes") works
try:
    from pdf2image import convert_from_bytes  # type: ignore
    _PDF2IMAGE_AVAILABLE = True
except ImportError:
    convert_from_bytes = None  # type: ignore
    _PDF2IMAGE_AVAILABLE = False


def pdf_to_images(pdf_bytes: bytes) -> List[Image.Image]:
    """
    Convert PDF bytes to a list of PIL Images, one per page.

    Uses pdf2image with Poppler. Requires 'poppler-utils' system package.

    Args:
        pdf_bytes: Raw PDF file content.

    Returns:
        List of PIL Images in RGB mode, one per page.
        Returns an empty list if conversion fails.

    Raises:
        RuntimeError if pdf2image is not installed.
    """
    if not _PDF2IMAGE_AVAILABLE or convert_from_bytes is None:
        raise RuntimeError(
            "pdf2image is not installed. Install it with: pip install pdf2image"
        )

    try:
        images = convert_from_bytes(
            pdf_bytes,
            dpi=RASTER_DPI,
            fmt="png",
            thread_count=1,         # single thread for CPU-only deployment
            use_pdftocairo=True,    # higher quality than pdftoppm for text
            grayscale=False,        # keep colour; preprocessor will convert
        )
        logger.info("PDF converted to %d page image(s) at %d DPI.", len(images), RASTER_DPI)
        return [img.convert("RGB") for img in images]

    except Exception as exc:
        logger.error("PDF to image conversion failed: %s", exc)
        return []


def image_bytes_to_pil(image_bytes: bytes) -> Image.Image:
    """
    Convert raw image bytes (JPEG / PNG) to a PIL Image.
    Multi-frame images (animated GIFs etc.) return the first frame only.
    """
    img = Image.open(io.BytesIO(image_bytes))
    img.load()          # force decode before the BytesIO is GC'd
    return img.convert("RGB")
