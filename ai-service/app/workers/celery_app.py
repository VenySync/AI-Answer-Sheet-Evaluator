"""
Celery application – scaffold.
Workers for OCR and evaluation tasks will be registered from Phase 5 onwards.
"""

from celery import Celery
from app.config import settings

celery_app = Celery(
    "evaluator_ai",
    broker=settings.redis_url,
    backend=settings.redis_url,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)

# Phase 5+: register OCR tasks
# celery_app.autodiscover_tasks(["app.workers.ocr_tasks"])
