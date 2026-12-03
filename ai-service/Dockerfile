# CPU-compatible image (no CUDA)
FROM python:3.11-slim

WORKDIR /app

# System dependencies for OpenCV (Phase 5+)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libsm6 libxext6 libxrender-dev libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# Install only the non-ML packages for now
RUN pip install --no-cache-dir fastapi uvicorn[standard] pydantic pydantic-settings \
    celery redis psycopg2-binary sqlalchemy python-dotenv httpx python-multipart

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
