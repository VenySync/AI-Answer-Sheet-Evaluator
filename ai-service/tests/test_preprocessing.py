"""
Image Preprocessor Tests — Phase 5

Tests deskew, threshold, and the full preprocess() pipeline.
Uses synthetic PIL Images — no real answer sheet files needed.
Skipped automatically when opencv-python-headless is not installed.
"""
import numpy as np
import pytest

cv2_available = True
try:
    import cv2  # noqa: F401
except ImportError:
    cv2_available = False

pytestmark = pytest.mark.skipif(
    not cv2_available,
    reason="opencv-python-headless not installed; skipping preprocessing tests",
)

from PIL import Image
from app.services.image_preprocessor import deskew, threshold, preprocess


# ─── Helpers ─────────────────────────────────────────────────────────────────

def white_image(w=200, h=200) -> Image.Image:
    return Image.fromarray(np.ones((h, w, 3), dtype=np.uint8) * 255, "RGB")


def black_image(w=200, h=200) -> Image.Image:
    return Image.fromarray(np.zeros((h, w, 3), dtype=np.uint8), "RGB")


def noisy_image(w=200, h=200, seed=42) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = rng.integers(0, 256, (h, w, 3), dtype=np.uint8)
    return Image.fromarray(arr, "RGB")


def horizontal_lines_image(w=400, h=300) -> Image.Image:
    """Image with horizontal black lines on white — typical of lined paper."""
    arr = np.ones((h, w, 3), dtype=np.uint8) * 255
    for y in range(20, h, 30):
        arr[y, :] = 0
    return Image.fromarray(arr, "RGB")


# ─── Deskew ──────────────────────────────────────────────────────────────────

def test_deskew_returns_pil_image():
    img = white_image()
    result = deskew(img)
    assert isinstance(result, Image.Image)


def test_deskew_does_not_modify_original():
    img = white_image()
    original_arr = np.array(img).copy()
    deskew(img)
    assert np.array_equal(np.array(img), original_arr)


def test_deskew_preserves_dimensions_approximately():
    """Deskewed image should have the same dimensions as input."""
    img = horizontal_lines_image()
    result = deskew(img)
    # Allow ±2px for rounding
    assert abs(result.size[0] - img.size[0]) <= 2
    assert abs(result.size[1] - img.size[1]) <= 2


def test_deskew_handles_blank_image():
    """Blank image (no text pixels) should be returned as-is."""
    img = white_image()
    result = deskew(img)
    assert result.size == img.size


def test_deskew_handles_all_black():
    """All-black image should not raise."""
    img = black_image()
    result = deskew(img)
    assert isinstance(result, Image.Image)


# ─── Threshold ───────────────────────────────────────────────────────────────

def test_threshold_returns_pil_image():
    img = noisy_image()
    result = threshold(img)
    assert isinstance(result, Image.Image)


def test_threshold_does_not_modify_original():
    img = noisy_image()
    original_arr = np.array(img).copy()
    threshold(img)
    assert np.array_equal(np.array(img), original_arr)


def test_threshold_output_is_binary():
    """Adaptive threshold should produce a binary (0/255) image."""
    img = horizontal_lines_image()
    result = threshold(img)
    arr = np.array(result.convert("L"))
    unique_values = set(arr.flatten().tolist())
    # Allow only 0 and 255
    assert unique_values.issubset({0, 255})


def test_threshold_output_mode_is_rgb():
    """Output must be RGB so OCR engines can consume it."""
    img = white_image()
    result = threshold(img)
    assert result.mode == "RGB"


def test_threshold_preserves_dimensions():
    img = noisy_image(w=300, h=250)
    result = threshold(img)
    assert result.size == img.size


# ─── Full pipeline ────────────────────────────────────────────────────────────

def test_preprocess_returns_pil_image():
    img = noisy_image()
    result = preprocess(img)
    assert isinstance(result, Image.Image)


def test_preprocess_does_not_modify_original():
    img = horizontal_lines_image()
    original_arr = np.array(img).copy()
    preprocess(img)
    assert np.array_equal(np.array(img), original_arr)


def test_preprocess_without_deskew():
    """With deskew_enabled=False only threshold is applied."""
    img = horizontal_lines_image()
    result = preprocess(img, deskew_enabled=False)
    assert isinstance(result, Image.Image)
    # Thresholded output should be binary
    arr = np.array(result.convert("L"))
    unique_values = set(arr.flatten().tolist())
    assert unique_values.issubset({0, 255})


def test_preprocess_handles_small_image():
    """Very small images should not raise errors."""
    img = white_image(w=10, h=10)
    result = preprocess(img)
    assert isinstance(result, Image.Image)


def test_preprocess_handles_large_image():
    """Large images should process without error."""
    img = noisy_image(w=2480, h=3508)  # A4 at 300 DPI
    result = preprocess(img)
    assert isinstance(result, Image.Image)
