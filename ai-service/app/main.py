"""
AI Service — FastAPI Application
Phase 5: OCR Pipeline
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.ocr_router import router as ocr_router
from app.api.evaluation_router import router as evaluation_router

app = FastAPI(
    title="AI Answer Sheet Evaluator — AI Service",
    description="Multilingual handwriting OCR and semantic evaluation engine.",
    version="0.5.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4000", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "ai-service",
        "phase": "5+6 — OCR + NLP evaluation pipeline",
        "ocr": "PaddleOCR (English) + Tesseract (Tamil/Sinhala) + TrOCR fallback",
    }


# Phase 5: OCR routes
app.include_router(ocr_router)

# Phase 6: Evaluation routes
app.include_router(evaluation_router)

# Phase 6+: Evaluation routes
# from app.api import eval_router
# app.include_router(eval_router, prefix="/api/eval")

# Phase 9+: Research routes
# from app.api import research_router
# app.include_router(research_router, prefix="/api/research")
