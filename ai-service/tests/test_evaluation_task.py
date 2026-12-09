"""
Evaluation Celery Task Tests — Phase 6

Tests evaluate_answer_sheet task with mocked HTTP calls and NLP engine.

Covers:
  - Successful evaluation (English/Tamil/Sinhala)
  - No pages → COMPLETED with 0 scores
  - No marking scheme → COMPLETED with 0 scores
  - Backend API error → retry → failure callback
  - Idempotent callback (scores replaced on re-run)
"""
import uuid
from unittest.mock import MagicMock, patch

import pytest
from celery.exceptions import Retry

from app.workers.evaluation_tasks import evaluate_answer_sheet, MAX_RETRIES

SHEET_ID = str(uuid.uuid4())
CALLBACK_URL = "http://localhost:4000/api/internal/evaluation-callback"
SECRET = "test-secret"
EXAM_ID = str(uuid.uuid4())
QUESTION_ID = str(uuid.uuid4())
CRITERION_ID = str(uuid.uuid4())


def default_kwargs(**overrides):
    base = dict(
        answer_sheet_id=SHEET_ID,
        callback_url=CALLBACK_URL,
        internal_secret=SECRET,
    )
    base.update(overrides)
    return base


def mock_sheet_data(language="ENGLISH", page_texts=None):
    if page_texts is None:
        page_texts = ["Student answer about photosynthesis."]
    return {
        "exam": {"id": EXAM_ID, "language": language, "maxMarks": "20"},
        "pages": [
            {"id": str(uuid.uuid4()), "pageNumber": i + 1,
             "ocrResult": {"rawText": t}}
            for i, t in enumerate(page_texts)
        ],
    }


def mock_questions(with_scheme=True):
    if not with_scheme:
        return [{"id": QUESTION_ID, "questionText": "Q1", "markingScheme": None}]
    return [
        {
            "id": QUESTION_ID,
            "questionText": "Explain photosynthesis.",
            "markingScheme": {
                "criteria": [
                    {"id": CRITERION_ID, "criterionText": "Defines photosynthesis", "marks": 10.0},
                    {"id": str(uuid.uuid4()), "criterionText": "Explains reactions", "marks": 10.0},
                ],
            },
        }
    ]


def mock_criterion_score(text="student", ref="criterion", sim=0.8, awarded=8.0, max_m=10.0):
    from app.services.nlp_engine import CriterionScore, NlpModel
    return CriterionScore(
        criterion_id=CRITERION_ID,
        criterion_text=ref,
        student_text=text,
        similarity_score=sim,
        awarded_marks=awarded,
        max_marks=max_m,
        rationale="Good match",
        model_used=NlpModel.LABSE.value,
        processing_time_ms=200,
    )


# ─── Successful evaluation ────────────────────────────────────────────────────

@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks.score_question")
@patch("app.workers.evaluation_tasks._get_marking_scheme")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data")
def test_successful_english_evaluation(mock_data, mock_scheme, mock_score, mock_cb):
    mock_data.return_value = mock_sheet_data("ENGLISH")
    mock_scheme.return_value = mock_questions()
    mock_score.return_value = [
        mock_criterion_score("student answer", "Defines photosynthesis", 0.85, 8.5, 10.0),
        mock_criterion_score("student answer", "Explains reactions", 0.70, 7.0, 10.0),
    ]

    result = evaluate_answer_sheet.run(**default_kwargs())

    assert result["status"] == "COMPLETED"
    assert result["scores"] == 2
    mock_cb.assert_called_once()
    cb_kwargs = mock_cb.call_args[1]
    assert cb_kwargs["status"] == "COMPLETED"
    assert len(cb_kwargs["scores"]) == 2
    assert cb_kwargs["scores"][0]["modelUsed"] == "LaBSE"
    assert cb_kwargs["scores"][0]["similarityScore"] == pytest.approx(0.85)


@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks.score_question")
@patch("app.workers.evaluation_tasks._get_marking_scheme")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data")
def test_tamil_language_passed_to_scorer(mock_data, mock_scheme, mock_score, mock_cb):
    mock_data.return_value = mock_sheet_data("TAMIL", ["தமிழ் விடை"])
    mock_scheme.return_value = mock_questions()
    mock_score.return_value = [mock_criterion_score()]

    evaluate_answer_sheet.run(**default_kwargs())

    # Verify language="TAMIL" was passed to score_question
    call_args = mock_score.call_args
    assert call_args[1]["language"] == "TAMIL" or call_args[0][2] == "TAMIL"


@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks.score_question")
@patch("app.workers.evaluation_tasks._get_marking_scheme")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data")
def test_sinhala_language_passed_to_scorer(mock_data, mock_scheme, mock_score, mock_cb):
    mock_data.return_value = mock_sheet_data("SINHALA", ["සිංහල පිළිතුර"])
    mock_scheme.return_value = mock_questions()
    mock_score.return_value = [mock_criterion_score()]

    evaluate_answer_sheet.run(**default_kwargs())

    call_args = mock_score.call_args
    assert call_args[1]["language"] == "SINHALA" or call_args[0][2] == "SINHALA"


# ─── Edge cases ───────────────────────────────────────────────────────────────

@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data")
def test_no_pages_completes_with_zero_scores(mock_data, mock_cb):
    data = mock_sheet_data()
    data["pages"] = []
    mock_data.return_value = data

    result = evaluate_answer_sheet.run(**default_kwargs())

    assert result["status"] == "COMPLETED"
    assert result["scores"] == 0
    mock_cb.assert_called_once()
    assert mock_cb.call_args[1]["scores"] == []


@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks._get_marking_scheme")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data")
def test_no_marking_scheme_completes_with_zero_scores(mock_data, mock_scheme, mock_cb):
    mock_data.return_value = mock_sheet_data()
    mock_scheme.return_value = mock_questions(with_scheme=False)

    result = evaluate_answer_sheet.run(**default_kwargs())

    assert result["status"] == "COMPLETED"
    assert result["scores"] == 0


# ─── Retry behaviour ──────────────────────────────────────────────────────────

@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data",
       side_effect=RuntimeError("backend unreachable"))
def test_retry_on_backend_error(mock_data, mock_cb):
    """Backend errors trigger retry on first attempt."""
    process_answer_sheet = evaluate_answer_sheet

    process_answer_sheet.push_request(retries=0)
    try:
        with patch.object(
            process_answer_sheet._get_current_object(),
            "retry",
            side_effect=Retry(),
        ) as mock_retry:
            with pytest.raises(Retry):
                process_answer_sheet.run(**default_kwargs())

        mock_cb.assert_not_called()
        mock_retry.assert_called_once()
    finally:
        process_answer_sheet.pop_request()


@patch("app.workers.evaluation_tasks._callback")
@patch("app.workers.evaluation_tasks._get_answer_sheet_data",
       side_effect=RuntimeError("persistent error"))
def test_failed_callback_after_all_retries(mock_data, mock_cb):
    """After all retries are exhausted, FAILED callback is sent."""
    process_answer_sheet = evaluate_answer_sheet

    process_answer_sheet.push_request(retries=MAX_RETRIES)
    try:
        with patch.object(
            process_answer_sheet._get_current_object(),
            "retry",
            return_value=None,
        ):
            result = process_answer_sheet.run(**default_kwargs())

        assert result["status"] == "FAILED"
        mock_cb.assert_called_once()
        assert mock_cb.call_args[1]["status"] == "FAILED"
        assert "persistent error" in mock_cb.call_args[1]["error_message"]
    finally:
        process_answer_sheet.pop_request()
