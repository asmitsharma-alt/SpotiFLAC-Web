"""
All REST + WebSocket API endpoints.
"""
from __future__ import annotations

import asyncio
import json
import logging
import threading
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel

from ..config import SETTINGS_FILE, SESSION_FILE, PROFILES_FILE, QOBUZ_LOCAL_API_URL
from .websocket import ws_manager
from .download_manager import (
    DownloadJob, TrackStatus,
    create_job, get_job, run_download_job, build_zip
)

router = APIRouter()
logger = logging.getLogger(__name__)


# ══════════════════════════════════════════════════════════════════════════════
# WEBSOCKET
# ══════════════════════════════════════════════════════════════════════════════

@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws_manager.connect(ws)
    try:
        while True:
            # Keep connection alive; client can send pings
            await ws.receive_text()
    except WebSocketDisconnect:
        await ws_manager.disconnect(ws)


# ══════════════════════════════════════════════════════════════════════════════
# VERSION & STATUS
# ══════════════════════════════════════════════════════════════════════════════

@router.get("/version")
def get_version():
    try:
        import importlib.metadata
        return {"version": importlib.metadata.version("SpotiFLAC")}
    except Exception:
        return {"version": "unknown"}


@router.get("/version/latest")
def get_latest_version():
    try:
        import httpx
        r = httpx.get(
            "https://api.github.com/repos/ShuShuzinhuu/SpotiFLAC-Module-Version/releases/latest",
            headers={"Accept": "application/vnd.github.v3+json", "User-Agent": "SpotiFLAC-Web"},
            timeout=10,
        )
        data = r.json() if r.status_code == 200 else {}
        return {
            "latest_version": str(data.get("tag_name", "")).lstrip("v").strip(),
            "published_at": str(data.get("published_at", "")),
        }
    except Exception:
        return {"latest_version": "", "published_at": ""}


@router.get("/status/ffmpeg")
def get_ffmpeg_status():
    from SpotiFLAC.core.ffmpeg_check import check_ffmpeg
    return check_ffmpeg()


@router.get("/status/network")
def get_network_status():
    try:
        import httpx
        r = httpx.get("https://ipapi.co/json/", timeout=10)
        data = r.json() if r.status_code == 200 else {}
        return {
            "ip": data.get("ip", "Unavailable"),
            "country_name": data.get("country_name", "Unknown"),
            "country_code": data.get("country_code", ""),
        }
    except Exception:
        return {"ip": "Unavailable", "country_name": "Unknown", "country_code": ""}


# ══════════════════════════════════════════════════════════════════════════════
# METADATA FETCH
# ══════════════════════════════════════════════════════════════════════════════

class FetchRequest(BaseModel):
    url: str


def _fetch_metadata_thread(url: str, loop: asyncio.AbstractEventLoop):
    """
    Background thread: replaces SpotiFLAC_API.fetch_metadata().
    Detects URL platform, fetches metadata, pushes to clients via WS.
    """
    def push(coro):
        asyncio.run_coroutine_threadsafe(coro, loop)

    try:
        push(ws_manager.set_progress("Resolving URL…"))

        # Detect platform and pick metadata client
        url_lower = url.lower()
        tracks = []
        meta = {}

        if "spotify.com" in url_lower or "spotify:" in url_lower:
            from SpotiFLAC.providers.spotify_metadata import SpotifyMetadataClient
            client = SpotifyMetadataClient()
            result = client.resolve_url(url)
            tracks = result.get("tracks", [])
            meta = {
                "title": result.get("name", ""),
                "artist": result.get("artist", ""),
                "cover": result.get("cover_url", ""),
                "quality": "FLAC",
                "source": "spotify",
                "track_count": len(tracks),
            }
            if result.get("description"):
                meta["description"] = result["description"]
            if result.get("followers") is not None:
                meta["followers"] = result["followers"]
            if result.get("owner"):
                meta["owner"] = result["owner"]
            if result.get("release_date"):
                meta["release_date"] = result["release_date"]

        elif "tidal.com" in url_lower:
            from SpotiFLAC.providers.tidal_metadata import TidalMetadataClient
            client = TidalMetadataClient()
            result = client.resolve_url(url)
            tracks = result.get("tracks", [])
            meta = {
                "title": result.get("name", ""),
                "artist": result.get("artist", ""),
                "cover": result.get("cover_url", ""),
                "quality": "FLAC",
                "source": "tidal",
                "track_count": len(tracks),
            }

        elif "music.apple.com" in url_lower:
            from SpotiFLAC.providers.apple_music_metadata import AppleMusicMetadataClient
            client = AppleMusicMetadataClient()
            result = client.resolve_url(url)
            tracks = result.get("tracks", [])
            meta = {
                "title": result.get("name", ""),
                "artist": result.get("artist", ""),
                "cover": result.get("cover_url", ""),
                "quality": "AAC",
                "source": "apple",
                "track_count": len(tracks),
            }
        else:
            push(ws_manager.log("Unsupported URL. Paste a Spotify, Tidal, or Apple Music link.", "error"))
            return

        push(ws_manager.set_metadata(meta))

        # Serialise tracks to dicts
        track_list = []
        for i, t in enumerate(tracks):
            if hasattr(t, "model_dump"):
                td = t.model_dump()
            elif hasattr(t, "__dict__"):
                td = dict(t.__dict__)
            else:
                td = dict(t) if isinstance(t, dict) else {}
            td["_index"] = i
            track_list.append(td)

        push(ws_manager.show_tracklist(track_list))
        push(ws_manager.set_progress(f"Found {len(track_list)} tracks."))

        # Save to history
        try:
            import sys, os
            sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
            from SpotiFLAC.core.session_memory import add_url_to_history
            add_url_to_history({
                "url": url,
                "label": meta.get("title", ""),
                "cover": meta.get("cover", ""),
                "track_count": len(track_list),
                "url_type": meta.get("source", ""),
                "artist": meta.get("artist", ""),
            })
        except Exception as he:
            logger.warning("History write failed: %s", he)

    except Exception as e:
        logger.exception("fetch_metadata error: %s", e)
        asyncio.run_coroutine_threadsafe(
            ws_manager.log(f"Error fetching metadata: {e}", "error"), loop
        )


@router.post("/fetch")
async def fetch_metadata(req: FetchRequest):
    loop = asyncio.get_event_loop()
    threading.Thread(
        target=_fetch_metadata_thread, args=(req.url, loop), daemon=True
    ).start()
    return {"status": "started"}


# ══════════════════════════════════════════════════════════════════════════════
# DOWNLOAD
# ══════════════════════════════════════════════════════════════════════════════

class DownloadRequest(BaseModel):
    url: str
    indices: list[int] = []
    config: dict[str, Any] = {}


@router.post("/download")
async def start_download(req: DownloadRequest):
    job = create_job(req.url)
    loop = asyncio.get_event_loop()

    # Pre-populate track stubs so the UI can see the queue immediately
    for i in req.indices:
        job.tracks.append(TrackStatus(index=i, title=f"Track {i+1}", artist=""))

    threading.Thread(
        target=run_download_job,
        args=(job, req.indices, req.config, loop),
        daemon=True,
    ).start()

    return {"job_id": job.job_id, "status": "started"}


@router.get("/download/{job_id}/status")
def get_job_status(job_id: str):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {
        "job_id": job.job_id,
        "status": job.status,
        "succeeded": job.succeeded,
        "failed": job.failed,
        "tracks": [
            {
                "index": t.index,
                "title": t.title,
                "artist": t.artist,
                "status": t.status,
                "progress": t.progress,
                "file_path": t.file_path,
                "error": t.error,
            }
            for t in job.tracks
        ],
    }


@router.get("/download/{job_id}/file/{filename}")
def download_file(job_id: str, filename: str):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    file_path = job.output_dir / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(
        path=str(file_path),
        filename=filename,
        media_type="application/octet-stream",
    )


@router.get("/download/{job_id}/zip")
def download_zip(job_id: str):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    zip_bytes = build_zip(job)
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=SpotiFLAC-{job_id[:8]}.zip"},
    )


# ══════════════════════════════════════════════════════════════════════════════
# SEARCH
# ══════════════════════════════════════════════════════════════════════════════

class SearchRequest(BaseModel):
    query: str
    limit: int = 50


def _search_thread(query: str, limit: int, loop: asyncio.AbstractEventLoop):
    def push(coro):
        asyncio.run_coroutine_threadsafe(coro, loop)
    try:
        from SpotiFLAC.providers.spotify_metadata import SpotifyMetadataClient
        client = SpotifyMetadataClient()
        results = client.search(query, limit=limit)

        def _track_to_dict(t):
            return {
                "id": getattr(t, "id", ""),
                "title": getattr(t, "title", ""),
                "name": getattr(t, "title", ""),
                "artists": getattr(t, "artists", ""),
                "artist": getattr(t, "artists", ""),
                "album": getattr(t, "album", ""),
                "album_name": getattr(t, "album", ""),
                "duration_ms": getattr(t, "duration_ms", 0),
                "cover": getattr(t, "cover_url", ""),
                "images": getattr(t, "cover_url", ""),
                "external_url": getattr(t, "external_url", ""),
                "preview_url": getattr(t, "preview_url", ""),
                "playcount": getattr(t, "plays", ""),
                "is_explicit": getattr(t, "is_explicit", False),
                "isrc": getattr(t, "isrc", ""),
                "type": "track",
                "provider": "spotify",
            }

        out = {
            "tracks": [_track_to_dict(t) for t in results.get("tracks", [])[:limit]],
            "albums": results.get("albums", [])[:limit],
            "artists": results.get("artists", [])[:limit],
            "playlists": results.get("playlists", [])[:limit],
        }
        push(ws_manager.search_results(out))
    except Exception as e:
        push(ws_manager.search_error(str(e)))


@router.post("/search")
async def search_provider(req: SearchRequest):
    if not req.query:
        return {"status": "empty"}
    loop = asyncio.get_event_loop()
    threading.Thread(target=_search_thread, args=(req.query, req.limit, loop), daemon=True).start()
    return {"status": "started"}


@router.get("/home-feed")
def get_home_feed():
    try:
        from SpotiFLAC.core.spotfetch import SpotifyWebClient
        from SpotiFLAC.providers.spotify_metadata import parse_home_feed
        client = SpotifyWebClient()
        raw = client.get_home_feed()
        return parse_home_feed(raw)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/track/{track_id}/preview")
def get_track_preview(track_id: str):
    try:
        from SpotiFLAC.providers.spotify_metadata import SpotifyMetadataClient
        client = SpotifyMetadataClient()
        url = client.get_preview_url(track_id)
        return {"preview_url": url}
    except Exception as e:
        return {"preview_url": None, "error": str(e)}


@router.get("/artist/images")
def get_artist_images(url: str):
    try:
        from SpotiFLAC.providers.spotify_metadata import SpotifyMetadataClient
        client = SpotifyMetadataClient()
        images = client.get_artist_images(url)
        return {"images": images}
    except Exception as e:
        return {"images": [], "error": str(e)}


# ══════════════════════════════════════════════════════════════════════════════
# SETTINGS
# ══════════════════════════════════════════════════════════════════════════════

@router.get("/settings")
def load_settings():
    try:
        if SETTINGS_FILE.exists():
            return json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {}


@router.post("/settings")
def save_settings(cfg: dict):
    try:
        SETTINGS_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
        return {"ok": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ══════════════════════════════════════════════════════════════════════════════
# PROFILES
# ══════════════════════════════════════════════════════════════════════════════

@router.get("/profiles")
def get_profiles():
    try:
        from SpotiFLAC.core.profiles import list_profiles
        return list_profiles()
    except Exception:
        return []


@router.get("/profiles/{name}")
def load_profile(name: str):
    try:
        from SpotiFLAC.core.profiles import get_profile
        data = get_profile(name)
        return data or {}
    except Exception:
        return {}


@router.post("/profiles/{name}")
def save_profile(name: str, cfg: dict):
    try:
        from SpotiFLAC.core.profiles import save_profile as _save
        _save(name, cfg)
        return {"ok": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/profiles/{name}")
def delete_profile(name: str):
    try:
        from SpotiFLAC.core.profiles import delete_profile as _del
        return {"deleted": _del(name)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ══════════════════════════════════════════════════════════════════════════════
# HISTORY
# ══════════════════════════════════════════════════════════════════════════════

@router.get("/history")
def get_history():
    try:
        from SpotiFLAC.core.session_memory import get_url_history
        return get_url_history()
    except Exception:
        return []


class RemoveHistoryRequest(BaseModel):
    url: str


@router.delete("/history")
def remove_history_item(req: RemoveHistoryRequest):
    try:
        from SpotiFLAC.core.session_memory import remove_url_from_history
        remove_url_from_history(req.url)
        return {"ok": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ══════════════════════════════════════════════════════════════════════════════
# HEALTH CHECK
# ══════════════════════════════════════════════════════════════════════════════

class HealthCheckRequest(BaseModel):
    services: list[str] = []


def _health_check_thread(services: list[str], loop: asyncio.AbstractEventLoop):
    import asyncio as aio
    def push(coro):
        aio.run_coroutine_threadsafe(coro, loop)
    try:
        from SpotiFLAC.core.health_check import run_health_check
        results = aio.run(run_health_check(services))
        payload = [
            {
                "provider": r.provider,
                "method": r.method,
                "url": r.url,
                "ok": r.ok,
                "latency": r.latency,
                "detail": r.detail,
            }
            for r in results
        ]
        push(ws_manager.update_health_results(payload))
    except Exception as e:
        push(ws_manager.log(f"Health check error: {e}", "error"))


@router.post("/health-check")
async def run_health_check_endpoint(req: HealthCheckRequest):
    loop = asyncio.get_event_loop()
    threading.Thread(
        target=_health_check_thread, args=(req.services, loop), daemon=True
    ).start()
    return {"status": "started"}


class ApiCheckRequest(BaseModel):
    url: str


@router.post("/check/qobuz")
def check_qobuz(req: ApiCheckRequest):
    return _check_api(req.url)


@router.post("/check/tidal")
def check_tidal(req: ApiCheckRequest):
    return _check_api(req.url)


def _check_api(url: str) -> dict:
    try:
        import httpx
        r = httpx.get(url.strip(), follow_redirects=True, timeout=10)
        return {"ok": 200 <= r.status_code < 400, "status_code": r.status_code}
    except Exception as e:
        return {"ok": False, "error": str(e)}


# ══════════════════════════════════════════════════════════════════════════════
# LYRICS & COVERS
# ══════════════════════════════════════════════════════════════════════════════

class TrackDataRequest(BaseModel):
    title: str = ""
    artist: str = ""
    isrc: str = ""
    duration_ms: int = 0
    id: str = ""
    cover: str = ""
    type: str = "ALBUM"
    owner: str = ""


@router.post("/lyrics")
def download_lyrics(req: TrackDataRequest):
    try:
        from SpotiFLAC.core.lyrics import fetch_lyrics
        text, provider = fetch_lyrics(
            track_name=req.title,
            artist_name=req.artist,
            duration_s=req.duration_ms // 1000 if req.duration_ms else 0,
            track_id=req.id,
            isrc=req.isrc,
        )
        if not text:
            raise HTTPException(status_code=404, detail="Lyrics not found")
        return Response(
            content=text,
            media_type="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{req.artist} - {req.title}.lrc"'},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/cover")
def download_cover(req: TrackDataRequest):
    try:
        if not req.cover:
            raise HTTPException(status_code=400, detail="No cover URL provided")
        import httpx
        r = httpx.get(req.cover, timeout=15)
        r.raise_for_status()
        return Response(
            content=r.content,
            media_type="image/jpeg",
            headers={"Content-Disposition": f'attachment; filename="{req.artist} - {req.title}.jpg"'},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class BulkTracksRequest(BaseModel):
    tracks: list[dict]


@router.post("/covers/bulk")
async def download_all_covers(req: BulkTracksRequest):
    """Returns a ZIP of all covers."""
    import io, zipfile, httpx
    buf = io.BytesIO()
    async with httpx.AsyncClient() as client:
        with zipfile.ZipFile(buf, "w") as zf:
            for t in req.tracks:
                url = t.get("cover", "")
                title = t.get("title", "unknown")
                artist = t.get("artist", "")
                if not url:
                    continue
                try:
                    r = await client.get(url, timeout=15)
                    r.raise_for_status()
                    name = f"{artist} - {title}.jpg" if artist else f"{title}.jpg"
                    zf.writestr(name, r.content)
                except Exception:
                    continue
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=covers.zip"},
    )


@router.post("/lyrics/bulk")
async def download_all_lyrics(req: BulkTracksRequest):
    """Returns a ZIP of all LRC lyrics files."""
    import io, zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for t in req.tracks:
            try:
                from SpotiFLAC.core.lyrics import fetch_lyrics
                text, _ = fetch_lyrics(
                    track_name=t.get("title", ""),
                    artist_name=t.get("artist", ""),
                    duration_s=t.get("duration_ms", 0) // 1000,
                    track_id=t.get("id", ""),
                    isrc=t.get("isrc", ""),
                )
                if text:
                    title = t.get("title", "unknown")
                    artist = t.get("artist", "")
                    name = f"{artist} - {title}.lrc" if artist else f"{title}.lrc"
                    zf.writestr(name, text)
            except Exception:
                continue
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=lyrics.zip"},
    )
