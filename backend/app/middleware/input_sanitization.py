import re

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

# Reject null bytes, CRLF injection, and path traversal sequences
_DANGEROUS = re.compile(r"[\x00\r\n]|\.\.[/\\]")


class InputSanitizationMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        for value in request.query_params.values():
            if _DANGEROUS.search(value):
                return Response("Bad Request", status_code=400)
        return await call_next(request)
