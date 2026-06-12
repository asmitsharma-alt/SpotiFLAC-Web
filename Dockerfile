# ── Stage 1: Build React frontend ─────────────────────────────────────────────
FROM node:20-slim AS frontend-build

WORKDIR /build

# Install deps first (layer cache)
COPY frontend/package*.json ./
RUN npm ci --silent

# Copy source and build
COPY frontend/ ./
RUN npm run build
# Output: /build/dist/


# ── Stage 2: Python backend ────────────────────────────────────────────────────
FROM python:3.12-slim

# Install ffmpeg (needed for audio processing)
RUN apt-get update && \
    apt-get install -y --no-install-recommends ffmpeg curl && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps (layer cache)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend
COPY web/       ./web/
COPY SpotiFLAC/ ./SpotiFLAC/

# Copy built frontend from stage 1
COPY --from=frontend-build /build/dist ./frontend/dist/

# Runtime directories
RUN mkdir -p /app/data /app/tmp

EXPOSE 8080

# Render sets $PORT automatically; fall back to 8080
CMD ["sh", "-c", "uvicorn web.server:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
