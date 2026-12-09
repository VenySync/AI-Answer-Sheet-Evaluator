"""
AI Service Configuration — Phase 5
"""
from pydantic_settings import BaseSettings
from pydantic import ConfigDict


class Settings(BaseSettings):
    model_config = ConfigDict(env_file="../.env", extra="ignore")

    database_url: str = "postgresql://postgres:password@localhost:5432/answer_evaluator_db"
    redis_url: str = "redis://localhost:6379"
    backend_url: str = "http://localhost:4000"
    environment: str = "development"

    # Shared secret for internal backend ↔ AI service communication
    internal_api_secret: str = "change-this-internal-secret"

    # Path to the shared upload directory (same dir mounted in both services)
    upload_dir: str = "./uploads"

    # OCR settings
    pdf_raster_dpi: int = 200
    paddleocr_fallback_threshold: float = 0.5


settings = Settings()
