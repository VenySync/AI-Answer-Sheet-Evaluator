"""
Celery application — Phase 5

Workers for OCR processing are registered here.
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
    # Retry policy defaults
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    # Result expiry (keep for 24 hours for debugging)
    result_expires=86400,
)

# Phase 5: register OCR tasks
celery_app.autodiscover_tasks(["app.workers.ocr_tasks"])
# Phase 6: register evaluation tasks
celery_app.autodiscover_tasks(["app.workers.evaluation_tasks"])
