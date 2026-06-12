"""
SpotiFLAC Web — Server Configuration
"""
from __future__ import annotations
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parents[1]

# ── Network ──────────────────────────────────────────────────────────────────
HOST: str = os.getenv("HOST", "0.0.0.0")
PORT: int = int(os.getenv("PORT", "8080"))

# Comma-separated list of allowed client IPs.
# Empty string = allow all (useful for local dev / behind a trusted reverse proxy).
# Example: "127.0.0.1,192.168.1.100"
ALLOWED_IPS_RAW: str = os.getenv("ALLOWED_IPS", "")
ALLOWED_IPS: list[str] = (
    [ip.strip() for ip in ALLOWED_IPS_RAW.split(",") if ip.strip()]
    if ALLOWED_IPS_RAW.strip()
    else []
)

# ── Paths ─────────────────────────────────────────────────────────────────────
DATA_DIR: Path = Path(os.getenv("DATA_DIR", str(BASE_DIR / "data")))
TEMP_DIR: Path = Path(os.getenv("TEMP_DIR", str(BASE_DIR / "tmp")))

DATA_DIR.mkdir(parents=True, exist_ok=True)
TEMP_DIR.mkdir(parents=True, exist_ok=True)

SETTINGS_FILE: Path = DATA_DIR / "settings.json"
SESSION_FILE: Path  = DATA_DIR / "session.json"
PROFILES_FILE: Path = DATA_DIR / "profiles.json"

# ── Providers ────────────────────────────────────────────────────────────────
QOBUZ_LOCAL_API_URL: str = os.getenv("QOBUZ_LOCAL_API_URL", "http://localhost:8000")

# ── Download ─────────────────────────────────────────────────────────────────
# How long (seconds) to keep completed job temp files before cleanup
JOB_TTL_SECONDS: int = int(os.getenv("JOB_TTL_SECONDS", "3600"))

# ── CORS ──────────────────────────────────────────────────────────────────────
CORS_ORIGINS: list[str] = ["*"]  # Tightened by IP middleware; fine to keep open
