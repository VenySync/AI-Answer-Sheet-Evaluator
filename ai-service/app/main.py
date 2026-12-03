"""
AI Service – FastAPI Application
Phase 2: Health check and scaffold only.
OCR/NLP functionality will be added from Phase 5 onwards.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="AI Answer Sheet Evaluator – AI Service",
    description="Multilingual handwriting OCR and semantic evaluation engine.",
    version="0.1.0",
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
        "phase": "2 – scaffold only",
        "ocr": "not yet initialised",
    }


# Phase 5+: OCR routes
# from app.api import ocr_router
# app.include_router(ocr_router, prefix="/api/ocr")

# Phase 6+: Evaluation routes
# from app.api import eval_router
# app.include_router(eval_router, prefix="/api/eval")

# Phase 9+: Research routes
# from app.api import research_router
# app.include_router(research_router, prefix="/api/research")
