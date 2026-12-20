# One image, used both locally (via docker-compose) and in production (Hugging Face Spaces).
FROM python:3.12-slim

# Don't buffer logs; don't write .pyc files
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Install deps first so Docker can cache this layer when only code changes
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the embedding model into the image so containers never download it at runtime
# (matters for Hugging Face Spaces cold starts).
ENV FASTEMBED_CACHE_PATH=/opt/fastembed
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('sentence-transformers/all-MiniLM-L6-v2')"

# Copy the application code
COPY app ./app

# Hugging Face Spaces expects the app on port 7860
ENV PORT=7860
EXPOSE 7860

# Shell form so ${PORT} is expanded at runtime
# --proxy-headers: behind Hugging Face's proxy every request would otherwise look like it comes from one IP,
# and the per-IP rate limit would become one limit shared by all visitors.
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips "*"
