"""
NLP Evaluation Engine — Phase 6

Scores student answer text against marking scheme criteria using
semantic similarity (cosine similarity of sentence embeddings).

═══════════════════════════════════════════════════════════════════════════════
MODEL CAPABILITY MATRIX (verified against upstream documentation)
═══════════════════════════════════════════════════════════════════════════════

┌─────────────────────────────────┬──────────────┬────────────┬──────────────┐
│ Model                           │ English      │ Tamil      │ Sinhala      │
├─────────────────────────────────┼──────────────┼────────────┼──────────────┤
│ LaBSE (google/labse)            │ ✓            │ ✓          │ ✓            │
│ Language-agnostic BERT          │ High quality │ Supported  │ Supported    │
│ Sentence Embeddings             │              │ (109 lang) │ (109 lang)   │
├─────────────────────────────────┼──────────────┼────────────┼──────────────┤
│ paraphrase-MiniLM-L6-v2         │ ✓            │ ✗          │ ✗            │
│ (sentence-transformers)         │ Fallback     │ English    │ English      │
│                                 │ Faster/small │ only       │ only         │
└─────────────────────────────────┴──────────────┴────────────┴──────────────┘

DECISION:
  Primary:  LaBSE (supports all three languages; ~model size 471 MB)
  Fallback: paraphrase-MiniLM-L6-v2 (English only; ~80 MB; faster)

Both are CPU-compatible. No GPU required.

NOTE: LaBSE model is downloaded from Hugging Face on first run (~471 MB).
Set HF_HOME environment variable to control the cache location.
═══════════════════════════════════════════════════════════════════════════════

ALL AI SCORES ARE PROVISIONAL. Teacher verification is mandatory before marks
are published to students (enforced at API and frontend layers).
═══════════════════════════════════════════════════════════════════════════════
"""
from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional

logger = logging.getLogger(__name__)

# Similarity threshold below which we consider the answer not relevant
MINIMUM_SIMILARITY = 0.0   # 0 = any similarity awards 0 marks (proportional)


class NlpModel(str, Enum):
    LABSE = "LaBSE"
    MINILM = "paraphrase-MiniLM-L6-v2"


@dataclass
class CriterionScore:
    criterion_id: Optional[str]
    criterion_text: str
    student_text: str
    similarity_score: float          # 0.0 – 1.0
    awarded_marks: float
    max_marks: float
    rationale: str
    model_used: str
    processing_time_ms: int
    metadata: dict = field(default_factory=dict)


# ─── Lazy model loader ────────────────────────────────────────────────────────

_model_cache: dict = {}


def _load_model(model_name: str):
    """
    Load a sentence-transformers model, caching it in memory for reuse
    across tasks in the same worker process.
    """
    if model_name in _model_cache:
        return _model_cache[model_name]

    from sentence_transformers import SentenceTransformer  # type: ignore

    logger.info("Loading NLP model: %s (first load may take a minute)…", model_name)
    start = time.monotonic()
    model = SentenceTransformer(model_name)
    elapsed = time.monotonic() - start
    logger.info("Model %s loaded in %.1fs.", model_name, elapsed)
    _model_cache[model_name] = model
    return model


def _get_model(language: str):
    """
    Return the appropriate sentence-transformers model for the given language.
    LaBSE is preferred for all languages; falls back to MiniLM for English only.
    """
    try:
        return _load_model("LaBSE"), NlpModel.LABSE
    except Exception as exc:
        logger.warning(
            "LaBSE not available (%s); falling back to paraphrase-MiniLM-L6-v2 "
            "(English only). Tamil/Sinhala evaluation quality will be degraded.",
            exc,
        )
        if language.upper() not in ("ENGLISH",):
            logger.warning(
                "paraphrase-MiniLM-L6-v2 is English-only. Similarity scores for "
                "%s text will not be reliable.", language,
            )
        return _load_model("paraphrase-MiniLM-L6-v2"), NlpModel.MINILM


# ─── Scoring ──────────────────────────────────────────────────────────────────

def _cosine_similarity(a, b) -> float:
    """Cosine similarity between two 1-D numpy arrays."""
    import numpy as np
    a = np.array(a, dtype=np.float32)
    b = np.array(b, dtype=np.float32)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b))


def score_criterion(
    student_text: str,
    criterion_text: str,
    max_marks: float,
    language: str,
    criterion_id: Optional[str] = None,
) -> CriterionScore:
    """
    Score one marking criterion against the student's answer text.

    Args:
        student_text:   OCR-extracted student answer (unverified).
        criterion_text: The criterion description from the marking scheme.
        max_marks:      Maximum marks for this criterion.
        language:       Exam language (ENGLISH / TAMIL / SINHALA).
        criterion_id:   Optional UUID of the MarkingCriterion DB record.

    Returns:
        CriterionScore with similarity, awarded marks, and rationale.
    """
    if not student_text.strip():
        return CriterionScore(
            criterion_id=criterion_id,
            criterion_text=criterion_text,
            student_text=student_text,
            similarity_score=0.0,
            awarded_marks=0.0,
            max_marks=max_marks,
            rationale="No student text provided (blank or unrecognised handwriting).",
            model_used=NlpModel.LABSE.value,
            processing_time_ms=0,
        )

    start = time.monotonic()
    model, model_enum = _get_model(language)

    # Encode both texts in a single batch call for efficiency
    embeddings = model.encode(
        [student_text, criterion_text],
        convert_to_numpy=True,
        show_progress_bar=False,
    )
    elapsed_ms = int((time.monotonic() - start) * 1000)

    similarity = _cosine_similarity(embeddings[0], embeddings[1])
    similarity = max(0.0, min(1.0, similarity))  # clamp to [0, 1]

    # Proportional mark award: awarded = similarity × max_marks
    awarded = round(similarity * max_marks, 2)

    # Generate a brief rationale
    pct = int(similarity * 100)
    if pct >= 80:
        rationale = f"Strong match ({pct}% similarity). Student answer closely addresses the criterion."
    elif pct >= 50:
        rationale = f"Partial match ({pct}% similarity). Student answer partially addresses the criterion."
    elif pct >= 20:
        rationale = f"Weak match ({pct}% similarity). Student answer has limited relevance to the criterion."
    else:
        rationale = f"Minimal match ({pct}% similarity). Student answer does not appear to address the criterion."

    return CriterionScore(
        criterion_id=criterion_id,
        criterion_text=criterion_text,
        student_text=student_text,
        similarity_score=round(similarity, 4),
        awarded_marks=awarded,
        max_marks=max_marks,
        rationale=rationale,
        model_used=model_enum.value,
        processing_time_ms=elapsed_ms,
        metadata={
            "language": language,
            "embedding_dim": len(embeddings[0]),
        },
    )


def score_question(
    student_texts: List[str],
    criteria: List[dict],
    language: str,
) -> List[CriterionScore]:
    """
    Score all criteria for one question.

    Args:
        student_texts: List of OCR-extracted page texts for this question.
                       Concatenated into one string before scoring.
        criteria:      List of dicts with keys: id, criterionText, marks (float).
        language:      Exam language string.

    Returns:
        List of CriterionScore, one per criterion.
    """
    # Concatenate all page text for this question
    combined_student_text = "\n".join(t for t in student_texts if t.strip())

    scores = []
    for c in criteria:
        score = score_criterion(
            student_text=combined_student_text,
            criterion_text=c["criterionText"],
            max_marks=float(c["marks"]),
            language=language,
            criterion_id=c.get("id"),
        )
        scores.append(score)

    return scores
