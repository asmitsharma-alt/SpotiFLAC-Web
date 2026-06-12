"""
SpotiFLAC Web — Main FastAPI application entry point.
"""
from __future__ import annotations
import logging
import sys
from pathlib import Path

# Ensure the project root is on sys.path so `SpotiFLAC` package is importable
_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from .config import HOST, PORT, CORS_ORIGINS
from .middleware import IPAllowlistMiddleware
from .api.routes import router as api_router

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s  %(name)s  %(message)s",
)

app = FastAPI(
    title="SpotiFLAC Web",
    description="Self-hosted web interface for SpotiFLAC music downloader",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# ── Middleware ─────────────────────────────────────────────────────────────────
app.add_middleware(IPAllowlistMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── API routes ────────────────────────────────────────────────────────────────
app.include_router(api_router, prefix="/api")

# ── Frontend static files ─────────────────────────────────────────────────────
_FRONTEND = _ROOT / "frontend" / "dist"

if _FRONTEND.exists():
    # Production build: serve Vite dist
    app.mount("/assets", StaticFiles(directory=str(_FRONTEND / "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        """Catch-all: serve index.html for client-side routing."""
        index = _FRONTEND / "index.html"
        return FileResponse(str(index))
else:
    # Dev mode hint
    @app.get("/", include_in_schema=False)
    async def dev_hint():
        return {
            "message": "SpotiFLAC Web API is running. "
                       "Run `cd frontend && npm run build` to serve the UI, "
                       "or `npm run dev` for hot-reload during development."
        }


# ── Startup / shutdown ────────────────────────────────────────────────────────
@app.on_event("startup")
async def on_startup():
    logging.getLogger("SpotiFLAC-Web").info(
        "Server started. Listening on http://%s:%d", HOST, PORT
    )


@app.on_event("shutdown")
async def on_shutdown():
    logging.getLogger("SpotiFLAC-Web").info("Server shutting down.")


# ── Dev runner ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("web.server:app", host=HOST, port=PORT, reload=True)
