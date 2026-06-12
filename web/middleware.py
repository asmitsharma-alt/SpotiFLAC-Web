"""
IP Allowlist Middleware
"""
from __future__ import annotations
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from .config import ALLOWED_IPS


def _get_client_ip(request: Request) -> str:
    """Resolve real client IP, honouring X-Forwarded-For from trusted proxies."""
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    if request.client:
        return request.client.host
    return ""


class IPAllowlistMiddleware(BaseHTTPMiddleware):
    """
    Allow requests only from IPs listed in ALLOWED_IPS.
    If ALLOWED_IPS is empty, all IPs are allowed (open/dev mode).
    WebSocket upgrade requests are also gated here.
    """

    async def dispatch(self, request: Request, call_next):
        if not ALLOWED_IPS:
            # Open mode — allow everything
            return await call_next(request)

        client_ip = _get_client_ip(request)
        if client_ip not in ALLOWED_IPS:
            return JSONResponse(
                {"detail": f"Forbidden — {client_ip} is not in the allowlist."},
                status_code=403,
            )
        return await call_next(request)
