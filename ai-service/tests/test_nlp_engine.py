"""
NLP Engine Unit Tests — Phase 6

Tests language routing, scoring logic, and fallback behaviour
in nlp_engine.py with the sentence-transformers model mocked.

Covers:
  - LaBSE used for all three languages (English/Tamil/Sinhala)
  - MiniLM fallback when LaBSE unavailable
  - Cosine similarity → awarded marks conversion
  - Empty student text → 0 marks, appropriate rationale
  - score_question aggregates criteria correctly
  - Language capability documented in log output
"""
import logging
from unittest.mock import MagicMock, patch

import numpy as np
import pytest

from app.services.nlp_engine import (
    score_criterion,
    score_question,
    _cosine_similarity,
    NlpModel,
    MINIMUM_SIMILARITY,
)


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _mock_model(embedding_a, embedding_b):
    """Return a mock SentenceTransformer whose encode() returns two embeddings."""
    mock = MagicMock()
    mock.encode.return_value = np.array([embedding_a, embedding_b], dtype=np.float32)
    return mock


# ─── Cosine similarity ────────────────────────────────────────────────────────

def test_cosine_similarity_identical():
    v = np.array([1.0, 0.0, 0.0])
    assert _cosine_similarity(v, v) == pytest.approx(1.0, abs=1e-5)


def test_cosine_similarity_orthogonal():
    a = np.array([1.0, 0.0])
    b = np.array([0.0, 1.0])
    assert _cosine_similarity(a, b) == pytest.approx(0.0, abs=1e-5)


def test_cosine_similarity_zero_vector():
    a = np.array([0.0, 0.0])
    b = np.array([1.0, 0.0])
    assert _cosine_similarity(a, b) == 0.0


def test_cosine_similarity_opposite():
    a = np.array([1.0, 0.0])
    b = np.array([-1.0, 0.0])
    result = _cosine_similarity(a, b)
    assert result == pytest.approx(-1.0, abs=1e-5)


# ─── score_criterion — empty text ─────────────────────────────────────────────

def test_score_criterion_empty_text_gives_zero():
    result = score_criterion(
        student_text="   ",
        criterion_text="Defines photosynthesis correctly",
        max_marks=10.0,
        language="ENGLISH",
    )
    assert result.similarity_score == 0.0
    assert result.awarded_marks == 0.0
    assert "blank" in result.rationale.lower() or "no student" in result.rationale.lower()
    assert result.processing_time_ms == 0


# ─── score_criterion — with mock model ───────────────────────────────────────

@patch("app.services.nlp_engine._get_model")
def test_score_criterion_high_similarity(mock_get_model):
    """High similarity → high awarded marks."""
    # Identical unit vectors → cosine = 1.0
    v = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    mock_model = _mock_model(v, v)
    mock_get_model.return_value = (mock_model, NlpModel.LABSE)

    result = score_criterion(
        student_text="Photosynthesis converts light to chemical energy.",
        criterion_text="Defines photosynthesis correctly",
        max_marks=10.0,
        language="ENGLISH",
    )
    assert result.similarity_score == pytest.approx(1.0, abs=0.01)
    assert result.awarded_marks == pytest.approx(10.0, abs=0.1)
    assert result.model_used == NlpModel.LABSE.value
    assert "strong" in result.rationale.lower()


@patch("app.services.nlp_engine._get_model")
def test_score_criterion_partial_similarity(mock_get_model):
    """Mid-range similarity → partial marks."""
    a = np.array([1.0, 0.0], dtype=np.float32)
    b = np.array([0.6, 0.8], dtype=np.float32)  # cosine ≈ 0.6
    mock_model = _mock_model(a, b)
    mock_get_model.return_value = (mock_model, NlpModel.LABSE)

    result = score_criterion(
        student_text="Partial answer",
        criterion_text="Reference criterion",
        max_marks=10.0,
        language="ENGLISH",
    )
    assert 0.0 < result.similarity_score < 1.0
    assert 0.0 < result.awarded_marks < 10.0
    assert result.awarded_marks == pytest.approx(result.similarity_score * 10.0, abs=0.05)


@patch("app.services.nlp_engine._get_model")
def test_score_criterion_zero_similarity(mock_get_model):
    """Zero similarity → zero marks."""
    a = np.array([1.0, 0.0], dtype=np.float32)
    b = np.array([0.0, 1.0], dtype=np.float32)
    mock_model = _mock_model(a, b)
    mock_get_model.return_value = (mock_model, NlpModel.LABSE)

    result = score_criterion(
        student_text="Irrelevant answer",
        criterion_text="Reference criterion",
        max_marks=5.0,
        language="ENGLISH",
    )
    assert result.similarity_score == pytest.approx(0.0, abs=0.05)
    assert result.awarded_marks == pytest.approx(0.0, abs=0.05)


@patch("app.services.nlp_engine._get_model")
def test_score_criterion_stores_criterion_id(mock_get_model):
    """criterion_id is passed through to the result."""
    v = np.array([1.0, 0.0], dtype=np.float32)
    mock_get_model.return_value = (_mock_model(v, v), NlpModel.LABSE)

    cid = "00000000-0000-0000-0000-000000000001"
    result = score_criterion(
        student_text="answer", criterion_text="criterion",
        max_marks=10.0, language="ENGLISH", criterion_id=cid,
    )
    assert result.criterion_id == cid


# ─── Language routing ─────────────────────────────────────────────────────────

@patch("app.services.nlp_engine._get_model")
def test_tamil_uses_labse(mock_get_model, caplog):
    """Tamil uses LaBSE (which supports 109 languages including Tamil)."""
    v = np.array([1.0, 0.0], dtype=np.float32)
    mock_get_model.return_value = (_mock_model(v, v), NlpModel.LABSE)

    result = score_criterion(
        student_text="தமிழ் விடை",
        criterion_text="விலக்கணம்",
        max_marks=5.0,
        language="TAMIL",
    )
    mock_get_model.assert_called_once_with("TAMIL")
    assert result.model_used == NlpModel.LABSE.value


@patch("app.services.nlp_engine._get_model")
def test_sinhala_uses_labse(mock_get_model):
    """Sinhala uses LaBSE."""
    v = np.array([1.0, 0.0], dtype=np.float32)
    mock_get_model.return_value = (_mock_model(v, v), NlpModel.LABSE)

    result = score_criterion(
        student_text="සිංහල පිළිතුර",
        criterion_text="නිශ්චිත ලකුණ",
        max_marks=5.0,
        language="SINHALA",
    )
    mock_get_model.assert_called_once_with("SINHALA")
    assert result.model_used == NlpModel.LABSE.value


# ─── LaBSE fallback to MiniLM ─────────────────────────────────────────────────

def test_labse_unavailable_falls_back_to_minilm(caplog):
    """When LaBSE fails to load, MiniLM is used for English."""
    call_count = [0]

    def _mock_load(model_name):
        call_count[0] += 1
        if model_name == "LaBSE":
            raise ImportError("sentence_transformers not installed")
        m = MagicMock()
        m.encode.return_value = np.array(
            [[1.0, 0.0], [0.9, 0.1]], dtype=np.float32
        )
        return m

    with patch("app.services.nlp_engine._load_model", side_effect=_mock_load), \
         caplog.at_level(logging.WARNING, logger="app.services.nlp_engine"):
        result = score_criterion(
            student_text="Some English text",
            criterion_text="English criterion",
            max_marks=10.0,
            language="ENGLISH",
        )

    assert result.model_used == NlpModel.MINILM.value
    assert "falling back" in caplog.text.lower()


# ─── score_question ───────────────────────────────────────────────────────────

@patch("app.services.nlp_engine._get_model")
def test_score_question_multiple_criteria(mock_get_model):
    """score_question returns one CriterionScore per criterion."""
    v = np.array([1.0, 0.0], dtype=np.float32)
    mock_get_model.return_value = (_mock_model(v, v), NlpModel.LABSE)

    criteria = [
        {"id": "crit-1", "criterionText": "Criterion A", "marks": 5.0},
        {"id": "crit-2", "criterionText": "Criterion B", "marks": 5.0},
    ]
    scores = score_question(
        student_texts=["Student wrote about topic A and B."],
        criteria=criteria,
        language="ENGLISH",
    )
    assert len(scores) == 2
    assert scores[0].criterion_id == "crit-1"
    assert scores[1].criterion_id == "crit-2"


@patch("app.services.nlp_engine._get_model")
def test_score_question_concatenates_pages(mock_get_model):
    """Multiple page texts are concatenated before scoring."""
    captured_texts = []

    def side_effect(language):
        m = MagicMock()
        def encode(texts, **kwargs):
            captured_texts.extend(texts)
            return np.array([[1.0, 0.0], [0.9, 0.1]], dtype=np.float32)
        m.encode = encode
        return m, NlpModel.LABSE

    mock_get_model.side_effect = side_effect

    score_question(
        student_texts=["Page 1 text.", "Page 2 text."],
        criteria=[{"id": "c1", "criterionText": "Some criterion", "marks": 10.0}],
        language="ENGLISH",
    )
    # First element passed to encode should be the combined text
    combined = captured_texts[0]
    assert "Page 1 text." in combined
    assert "Page 2 text." in combined


@patch("app.services.nlp_engine._get_model")
def test_score_question_empty_texts_gives_zero(mock_get_model):
    """Empty page texts result in 0 marks for all criteria."""
    scores = score_question(
        student_texts=["", "   "],
        criteria=[{"id": "c1", "criterionText": "Some criterion", "marks": 10.0}],
        language="ENGLISH",
    )
    assert len(scores) == 1
    assert scores[0].awarded_marks == 0.0
    mock_get_model.assert_not_called()  # no model needed for empty text
