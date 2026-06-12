"""
WebSocket Manager — broadcasts real-time events to all connected clients.
"""
from __future__ import annotations
import asyncio
import json
import logging
from typing import Any
from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket connections and broadcasts events."""

    def __init__(self):
        self._active: list[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        async with self._lock:
            self._active.append(ws)
        logger.debug("WS client connected. Total: %d", len(self._active))

    async def disconnect(self, ws: WebSocket):
        async with self._lock:
            try:
                self._active.remove(ws)
            except ValueError:
                pass
        logger.debug("WS client disconnected. Total: %d", len(self._active))

    async def broadcast(self, event: str, data: Any):
        """Send a JSON event message to all connected clients."""
        payload = json.dumps({"event": event, "data": data})
        dead: list[WebSocket] = []
        for ws in list(self._active):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            await self.disconnect(ws)

    # ── Convenience senders (mirror the original window.app_* callbacks) ──────

    async def log(self, message: str, type: str = ""):
        await self.broadcast("log", {"message": message, "type": type})

    async def set_progress(self, label: str):
        await self.broadcast("progress", {"label": label})

    async def set_metadata(self, data: dict):
        await self.broadcast("metadata", data)

    async def show_tracklist(self, tracks: list):
        await self.broadcast("tracklist", tracks)

    async def update_download_stats(self, payload: dict):
        await self.broadcast("download_stats", payload)

    async def download_finished(self, success: bool):
        await self.broadcast("download_finished", {"success": success})

    async def search_results(self, results: dict):
        await self.broadcast("search_results", results)

    async def search_error(self, message: str):
        await self.broadcast("search_error", {"message": message})

    async def update_health_results(self, results: list):
        await self.broadcast("health_results", results)

    async def show_ffmpeg_warning(self, data: dict):
        await self.broadcast("ffmpeg_warning", data)

    async def update_folder_label(self, path: str):
        await self.broadcast("folder_label", {"path": path})


# Global singleton — imported by routes.py and download_manager.py
ws_manager = ConnectionManager()
