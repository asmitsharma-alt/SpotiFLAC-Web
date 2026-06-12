"""
Job-based Download Manager
Handles download lifecycle: create job → run in background → stream file to browser → cleanup.
"""
from __future__ import annotations

import asyncio
import io
import logging
import os
import shutil
import time
import uuid
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from threading import Thread
from typing import Any

from ..config import TEMP_DIR, JOB_TTL_SECONDS

logger = logging.getLogger(__name__)


# ── Data structures ──────────────────────────────────────────────────────────

@dataclass
class TrackStatus:
    index: int
    title: str
    artist: str
    status: str = "queued"        # queued | downloading | done | failed | skipped
    progress: float = 0.0         # 0–100
    file_path: str | None = None
    error: str | None = None
    total_size: int = 0
    provider: str = ""


@dataclass
class DownloadJob:
    job_id: str
    url: str
    status: str = "pending"       # pending | running | complete | failed
    tracks: list[TrackStatus] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    finished_at: float | None = None
    output_dir: Path = field(default=Path("."))
    succeeded: int = 0
    failed: int = 0
    total_downloaded_bytes: int = 0


# ── Registry ─────────────────────────────────────────────────────────────────

_jobs: dict[str, DownloadJob] = {}


def get_job(job_id: str) -> DownloadJob | None:
    return _jobs.get(job_id)


def create_job(url: str) -> DownloadJob:
    job_id = str(uuid.uuid4())
    output_dir = TEMP_DIR / job_id
    output_dir.mkdir(parents=True, exist_ok=True)
    job = DownloadJob(job_id=job_id, url=url, output_dir=output_dir)
    _jobs[job_id] = job
    return job


def cleanup_old_jobs():
    """Remove jobs and temp dirs older than JOB_TTL_SECONDS."""
    now = time.time()
    dead = [
        jid for jid, j in list(_jobs.items())
        if (j.finished_at or j.created_at) + JOB_TTL_SECONDS < now
    ]
    for jid in dead:
        job = _jobs.pop(jid, None)
        if job and job.output_dir.exists():
            shutil.rmtree(job.output_dir, ignore_errors=True)
            logger.info("Cleaned up job %s", jid)


# ── Progress callback (passed into SpotiflacDownloader) ──────────────────────

class WebProgressCallback:
    """
    Adapter between SpotiflacDownloader's progress callbacks and our WebSocket manager.
    All ws_manager calls are fire-and-forget using asyncio.run_coroutine_threadsafe.
    """

    def __init__(self, job: DownloadJob, loop: asyncio.AbstractEventLoop):
        self.job = job
        self.loop = loop

    def _push(self, coro):
        asyncio.run_coroutine_threadsafe(coro, self.loop)

    def _build_stats_payload(self) -> dict:
        return {
            "total_downloaded": self.job.total_downloaded_bytes,
            "current_speed": 0,
            "queue": [
                {
                    "id": str(t.index),
                    "spotify_id": "",
                    "track_name": t.title,
                    "artist_name": t.artist,
                    "status": t.status,
                    "progress": t.progress,
                    "total_size": t.total_size,
                    "file_path": t.file_path or "",
                }
                for t in self.job.tracks
            ],
        }

    def on_track_start(self, index: int, title: str, artist: str):
        if index < len(self.job.tracks):
            self.job.tracks[index].status = "downloading"
        self._push_stats()

    def on_track_progress(self, index: int, downloaded: int, total: int):
        if index < len(self.job.tracks):
            t = self.job.tracks[index]
            t.total_size = total
            t.progress = (downloaded / total * 100) if total else 0
            self.job.total_downloaded_bytes += downloaded
        self._push_stats()

    def on_track_done(self, index: int, file_path: str, provider: str):
        if index < len(self.job.tracks):
            t = self.job.tracks[index]
            t.status = "done"
            t.progress = 100.0
            t.file_path = file_path
            t.provider = provider
        self.job.succeeded += 1
        self._push_stats()

    def on_track_failed(self, index: int, error: str):
        if index < len(self.job.tracks):
            t = self.job.tracks[index]
            t.status = "failed"
            t.error = error
        self.job.failed += 1
        self._push_stats()

    def on_track_skipped(self, index: int, file_path: str):
        if index < len(self.job.tracks):
            t = self.job.tracks[index]
            t.status = "skipped"
            t.file_path = file_path
        self._push_stats()

    def on_log(self, message: str, type: str = ""):
        from .websocket import ws_manager
        self._push(ws_manager.log(message, type))

    def on_progress_label(self, label: str):
        from .websocket import ws_manager
        self._push(ws_manager.set_progress(label))

    def _push_stats(self):
        from .websocket import ws_manager
        self._push(ws_manager.update_download_stats(self._build_stats_payload()))


# ── Download runner ──────────────────────────────────────────────────────────

# ── Stdout → WebSocket redirector ────────────────────────────────────────────

class _WsStdoutRedirector:
    """Captures print() output and forwards each line to the WebSocket log."""

    def __init__(self, original_stdout, log_fn):
        self._orig = original_stdout
        self._log = log_fn
        self._buf = ""

    def write(self, s):
        if self._orig:
            self._orig.write(s)
        self._buf += s
        while "\n" in self._buf:
            line, self._buf = self._buf.split("\n", 1)
            line = line.strip()
            if line:
                self._log(line, "info")

    def flush(self):
        if self._orig:
            self._orig.flush()
        if self._buf.strip():
            self._log(self._buf.strip(), "info")
            self._buf = ""


def run_download_job(
    job: DownloadJob,
    selected_indices: list[int],
    config: dict[str, Any],
    loop: asyncio.AbstractEventLoop,
):
    """
    Called in a background thread.
    Runs SpotiflacDownloader for the job and updates job state.
    """
    from .websocket import ws_manager
    from SpotiFLAC.downloader import SpotiflacDownloader, DownloadOptions

    job.status = "running"

    def _log(msg, t=""):
        asyncio.run_coroutine_threadsafe(ws_manager.log(msg, t), loop)

    def _push_stats():
        payload = {
            "total_downloaded": 0,
            "current_speed": 0,
            "queue": [
                {
                    "id": str(t.index),
                    "spotify_id": "",
                    "track_name": t.title,
                    "artist_name": t.artist,
                    "status": t.status,
                    "progress": t.progress,
                    "total_size": t.total_size,
                    "file_path": t.file_path or "",
                }
                for t in job.tracks
            ],
        }
        asyncio.run_coroutine_threadsafe(ws_manager.update_download_stats(payload), loop)

    # Redirect stdout so all print() from the downloader reaches the browser
    import sys
    original_stdout = sys.stdout
    redirector = _WsStdoutRedirector(original_stdout, _log)

    try:
        # Mark all tracks as downloading
        for t in job.tracks:
            t.status = "downloading"
        _push_stats()
        _log(f"Starting download for {len(job.tracks)} track(s)…", "info")

        opts = DownloadOptions(
            output_dir=str(job.output_dir),
            services=config.get("services", ["deezer"]),
            filename_format=config.get("filename_format", "{title} - {artist}"),
            use_track_numbers=config.get("use_track_numbers", False),
            use_album_track_numbers=config.get("use_album_track_numbers", False),
            use_artist_subfolders=config.get("use_artist_subfolders", False),
            use_album_subfolders=config.get("use_album_subfolders", False),
            first_artist_only=config.get("first_artist_only", False),
            quality=config.get("quality", "LOSSLESS"),
            allow_fallback=config.get("allow_fallback", True),
            embed_lyrics=config.get("lyrics", True),
            lyrics_providers=config.get("lyrics_providers", ["spotify", "lrclib"]),
            enrich_metadata=config.get("enrich_metadata", True),
            enrich_providers=config.get("enrich_providers", ["deezer"]),
            qobuz_local_api_url=config.get("qobuz_local_api_url"),
            track_max_retries=config.get("track_max_retries", 0),
            post_download_action="none",
            tidal_custom_api=config.get("tidal_custom_api"),
            timeout_s=config.get("timeout_s"),
        )

        # Redirect stdout during download so print() output reaches the browser
        sys.stdout = redirector
        downloader = SpotiflacDownloader(opts)
        downloader.run(job.url)
        sys.stdout = original_stdout
        redirector.flush()

        # Scan output directory for downloaded files
        audio_exts = {".flac", ".mp3", ".ogg", ".m4a", ".opus", ".wav", ".aac", ".wma"}
        downloaded_files = []

        # Debug: log ALL files in the output dir
        all_files = list(job.output_dir.rglob("*"))
        _log(f"Output dir: {job.output_dir}", "info")
        _log(f"Total files in output dir: {len([f for f in all_files if f.is_file()])}", "info")
        for f in all_files:
            if f.is_file():
                size_kb = f.stat().st_size / 1024
                _log(f"  → {f.name} ({size_kb:.1f} KB)", "info")
                if f.suffix.lower() in audio_exts:
                    downloaded_files.append(f)

        # Update track statuses based on what was actually downloaded
        for i, t in enumerate(job.tracks):
            if i < len(downloaded_files):
                t.status = "done"
                t.progress = 100.0
                t.file_path = str(downloaded_files[i])
                job.succeeded += 1
            else:
                t.status = "failed"
                t.progress = 100.0
                t.error = "No file downloaded (providers failed)"
                job.failed += 1

        # If we found more files than tracked stubs, add them
        if downloaded_files:
            _log(f"Downloaded {len(downloaded_files)} file(s).", "ok")
        else:
            _log("Download finished but no audio files found in output.", "warn")

        _push_stats()
        job.status = "complete"
    except Exception as e:
        sys.stdout = original_stdout
        logger.exception("Job %s failed: %s", job.job_id, e)
        job.status = "failed"
        for t in job.tracks:
            if t.status == "downloading":
                t.status = "failed"
                t.error = str(e)
        _push_stats()
        asyncio.run_coroutine_threadsafe(ws_manager.log(f"Download failed: {e}", "error"), loop)
    finally:
        sys.stdout = original_stdout
        job.finished_at = time.time()
        asyncio.run_coroutine_threadsafe(
            ws_manager.download_finished(job.status == "complete"), loop
        )
        cleanup_old_jobs()


# ── ZIP builder ──────────────────────────────────────────────────────────────

def build_zip(job: DownloadJob) -> bytes:
    """Package all successfully downloaded files into a ZIP and return as bytes."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for t in job.tracks:
            if t.file_path and Path(t.file_path).exists():
                zf.write(t.file_path, Path(t.file_path).name)
    return buf.getvalue()
