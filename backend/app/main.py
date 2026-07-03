import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.limiter import limiter
from app.middleware.input_sanitization import InputSanitizationMiddleware
from app.middleware.security_logging import SecurityLoggingMiddleware
from app.routers import answers, auth, debug, evaluations, interviews, sessions, snapshots, tts, users

app = FastAPI(title="Interview Screen API", version="1.0.0")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)
app.add_middleware(SecurityLoggingMiddleware)
app.add_middleware(InputSanitizationMiddleware)

app.include_router(auth.router)
app.include_router(interviews.router)
app.include_router(sessions.router)
app.include_router(answers.router)
app.include_router(evaluations.router)
app.include_router(snapshots.router)
app.include_router(tts.router)
app.include_router(users.router)
app.include_router(debug.router)


@app.get("/health")
def health():
    return {"status": "ok"}
