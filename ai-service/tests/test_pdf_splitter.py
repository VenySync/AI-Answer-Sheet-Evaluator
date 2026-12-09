"""
PDF Splitter Tests — Phase 5

Tests pdf_to_images() and image_bytes_to_pil().
Since pdf2image may not be installed on all dev machines, success tests
patch both _PDF2IMAGE_AVAILABLE=True and convert_from_bytes.
The "not installed" test patches _PDF2IMAGE_AVAILABLE=False.
"""
import io
from unittest.mock import patch, MagicMock

import pytest
from PIL import Image
import numpy as np


def _make_rgb_image(w=50, h=50) -> Image.Image:
    return Image.fromarray(
        (np.ones((h, w, 3), dtype=np.uint8) * 255),
        "RGB",
    )


# ─── pdf_to_images ────────────────────────────────────────────────────────────

def test_pdf_to_images_returns_list():
    """Returns a list of PIL Images — one per page."""
    from app.services import pdf_splitter as splitter_mod
    from app.services.pdf_splitter import pdf_to_images

    mock_fn = MagicMock(return_value=[_make_rgb_image(), _make_rgb_image()])
    with patch.object(splitter_mod, "_PDF2IMAGE_AVAILABLE", True), \
         patch.object(splitter_mod, "convert_from_bytes", mock_fn):
        result = pdf_to_images(b"%PDF-1.4 fake")

    assert isinstance(result, list)
    assert len(result) == 2
    for img in result:
        assert isinstance(img, Image.Image)
        assert img.mode == "RGB"


def test_pdf_to_images_single_page():
    """Single-page PDF returns a list of one image."""
    from app.services import pdf_splitter as splitter_mod
    from app.services.pdf_splitter import pdf_to_images

    mock_fn = MagicMock(return_value=[_make_rgb_image()])
    with patch.object(splitter_mod, "_PDF2IMAGE_AVAILABLE", True), \
         patch.object(splitter_mod, "convert_from_bytes", mock_fn):
        result = pdf_to_images(b"%PDF-1.4 fake")

    assert len(result) == 1


def test_pdf_to_images_returns_empty_on_error():
    """Conversion errors return an empty list rather than raising."""
    from app.services import pdf_splitter as splitter_mod
    from app.services.pdf_splitter import pdf_to_images

    mock_fn = MagicMock(side_effect=Exception("Poppler not found"))
    with patch.object(splitter_mod, "_PDF2IMAGE_AVAILABLE", True), \
         patch.object(splitter_mod, "convert_from_bytes", mock_fn):
        result = pdf_to_images(b"not-a-pdf")

    assert result == []


def test_pdf_to_images_raises_without_pdf2image():
    """RuntimeError is raised clearly if pdf2image is not installed."""
    from app.services import pdf_splitter as splitter_mod
    from app.services.pdf_splitter import pdf_to_images

    with patch.object(splitter_mod, "_PDF2IMAGE_AVAILABLE", False), \
         patch.object(splitter_mod, "convert_from_bytes", None):
        with pytest.raises(RuntimeError, match="pdf2image is not installed"):
            pdf_to_images(b"fake")


# ─── image_bytes_to_pil ───────────────────────────────────────────────────────

def test_image_bytes_to_pil_png():
    """Valid PNG bytes are converted to a PIL Image."""
    from app.services.pdf_splitter import image_bytes_to_pil

    img = Image.new("RGB", (10, 10), color=(255, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    result = image_bytes_to_pil(buf.getvalue())
    assert isinstance(result, Image.Image)
    assert result.mode == "RGB"
    assert result.size == (10, 10)


def test_image_bytes_to_pil_jpeg():
    """Valid JPEG bytes are converted to a PIL Image."""
    from app.services.pdf_splitter import image_bytes_to_pil

    img = Image.new("RGB", (20, 20), color=(0, 128, 0))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    result = image_bytes_to_pil(buf.getvalue())
    assert isinstance(result, Image.Image)
    assert result.mode == "RGB"


def test_image_bytes_to_pil_raises_on_invalid():
    """Invalid bytes raise an exception."""
    from app.services.pdf_splitter import image_bytes_to_pil

    with pytest.raises(Exception):
        image_bytes_to_pil(b"this is not an image")


# ─── Integration test (skipped without Poppler) ───────────────────────────────

@pytest.mark.integration
def test_pdf_to_images_real_poppler():
    """
    Real PDF→image conversion using Poppler (skipped if not installed).
    Run with: pytest -m integration
    """
    pytest.importorskip("pdf2image")
    import shutil
    if not shutil.which("pdftoppm") and not shutil.which("pdftocairo"):
        pytest.skip("Poppler (pdftoppm/pdftocairo) not installed")

    from app.services.pdf_splitter import pdf_to_images

    pdf_bytes = (
        b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n"
        b"xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n"
        b"0000000058 00000 n \n0000000115 00000 n \n"
        b"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF"
    )
    images = pdf_to_images(pdf_bytes)
    assert len(images) == 1
    assert images[0].mode == "RGB"
