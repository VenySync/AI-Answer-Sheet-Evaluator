# ─────────────────────────────────────────────────────────────────────────────
# AI Service Dockerfile — Phase 5 + 6
# CPU-compatible image. No CUDA required.
# ─────────────────────────────────────────────────────────────────────────────
FROM python:3.11-slim

WORKDIR /app

# ─── System dependencies ──────────────────────────────────────────────────────
# OpenCV runtime libs
# Poppler (pdf2image)
# Tesseract 5 + Tamil ('tam') and Sinhala ('sin') tessdata packs
# curl for health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libsm6 libxext6 libxrender-dev libgomp1 \
    poppler-utils \
    tesseract-ocr \
    tesseract-ocr-eng \
    tesseract-ocr-tam \
    tesseract-ocr-sin \
    curl \
    && rm -rf /var/lib/apt/lists/*

# ─── Python dependencies ──────────────────────────────────────────────────────
COPY requirements.txt .

# 1. Install CPU-only PyTorch (avoid pulling CUDA build, ~700 MB saving)
RUN pip install --no-cache-dir \
    torch==2.3.0 \
    --extra-index-url https://download.pytorch.org/whl/cpu

# 2. Install PaddlePaddle CPU build
RUN pip install --no-cache-dir \
    paddlepaddle==2.6.1 \
    -f https://www.paddlepaddle.org.cn/whl/linux/mkl/avx/stable.html

# 3. Install sentence-transformers for Phase 6 NLP evaluation
#    LaBSE (~471 MB) is downloaded at runtime (first use), not at build time.
#    Set HF_HOME to a persistent volume to avoid re-downloading on restart.
RUN pip install --no-cache-dir \
    "sentence-transformers==2.7.0"

# 4. Install remaining requirements
RUN pip install --no-cache-dir \
    "fastapi==0.111.0" \
    "uvicorn[standard]==0.29.0" \
    "python-multipart==0.0.9" \
    "pydantic==2.7.0" \
    "pydantic-settings==2.2.1" \
    "celery==5.3.6" \
    "redis==5.0.4" \
    "psycopg2-binary==2.9.9" \
    "sqlalchemy==2.0.29" \
    "httpx==0.27.0" \
    "python-dotenv==1.0.1" \
    "opencv-python-headless==4.9.0.80" \
    "Pillow==10.3.0" \
    "numpy==1.26.4" \
    "pdf2image==1.17.0" \
    "paddleocr==2.7.3" \
    "pytesseract==0.3.10" \
    "transformers==4.40.0"

# ─── Application code ─────────────────────────────────────────────────────────
COPY . .

# ─── Upload directory (shared volume mount point) ─────────────────────────────
RUN mkdir -p /app/uploads

# ─── HuggingFace model cache (mount as named volume in production) ────────────
ENV HF_HOME=/app/.cache/huggingface

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

# Default: run FastAPI server
# To run Celery worker: override CMD in docker-compose
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
