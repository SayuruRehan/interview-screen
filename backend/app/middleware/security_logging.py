import logging
import time

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

security_log = logging.getLogger("security")

_AUTH_PREFIXES = ("/auth/login", "/auth/register", "/auth/claim-invite")


class SecurityLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        start = time.time()
        response = await call_next(request)
        elapsed = int((time.time() - start) * 1000)
        ip = request.client.host if request.client else "unknown"
        path = request.url.path
        method = request.method

        # Auth attempt logging (success and failure)
        if method == "POST" and any(path.startswith(p) for p in _AUTH_PREFIXES):
            lvl = logging.INFO if response.status_code < 400 else logging.WARNING
            security_log.log(
                lvl,
                "AUTH path=%s status=%d ip=%s elapsed_ms=%d",
                path, response.status_code, ip, elapsed,
            )

        # Access control failures
        if response.status_code in (401, 403):
            security_log.warning(
                "ACCESS_DENIED path=%s method=%s status=%d ip=%s",
                path, method, response.status_code, ip,
            )

        # Input validation failures
        if response.status_code == 422:
            security_log.info(
                "VALIDATION_FAILURE path=%s method=%s ip=%s",
                path, method, ip,
            )

        return response
