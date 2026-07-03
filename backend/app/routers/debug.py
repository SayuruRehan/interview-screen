"""
Debug / diagnostics endpoints — dev use only.
Requires reviewer auth so they're not exposed publicly.
"""
import io
import struct
import time

from fastapi import APIRouter, Depends, HTTPException
from openai import AzureOpenAI

from app.config import settings
from app.dependencies import require_reviewer
from app.models.user import User

router = APIRouter(prefix="/debug", tags=["debug"])


def _minimal_wav(duration_ms: int = 500, sample_rate: int = 16000) -> bytes:
    """Return a short silent WAV file — enough for Azure STT to accept."""
    num_samples = sample_rate * duration_ms // 1000
    data_size = num_samples * 2  # 16-bit PCM
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF", 36 + data_size, b"WAVE",
        b"fmt ", 16, 1, 1,
        sample_rate, sample_rate * 2, 2, 16,
        b"data", data_size,
    )
    return header + b"\x00" * data_size


@router.get("/stt-ping")
def stt_ping(_: User = Depends(require_reviewer)):
    """
    Fire a real STT request with a short silent WAV and return full diagnostics.
    Use this to confirm which endpoint is being hit and whether Azure accepts calls.
    """
    last_request_url: list[str] = []

    # Wrap client with an event hook to capture the actual URL sent
    client = AzureOpenAI(
        azure_endpoint=settings.AZURE_SPEECH_ENDPOINT,
        api_key=settings.AZURE_SPEECH_API_KEY,
        api_version=settings.AZURE_SPEECH_API_VERSION,
    )

    def _capture_url(request):  # httpx request hook
        last_request_url.append(str(request.url))

    client._client.event_hooks["request"] = [_capture_url]

    wav = _minimal_wav()
    buf = io.BytesIO(wav)
    buf.name = "ping.wav"

    start = time.time()
    error_detail: str | None = None
    transcript_text: str | None = None
    status = "unknown"

    try:
        result = client.audio.transcriptions.create(
            model=settings.AZURE_STT_DEPLOYMENT,
            file=buf,
        )
        transcript_text = result.text
        status = "ok"
    except Exception as err:
        error_detail = f"{type(err).__name__}: {err}"
        status = "error"

    elapsed = round((time.time() - start) * 1000)

    return {
        "status": status,
        "config": {
            "endpoint": settings.AZURE_SPEECH_ENDPOINT,
            "api_version": settings.AZURE_SPEECH_API_VERSION,
            "deployment": settings.AZURE_STT_DEPLOYMENT,
            "key_prefix": settings.AZURE_SPEECH_API_KEY[:8] + "…",
        },
        "actual_url_called": last_request_url[0] if last_request_url else None,
        "elapsed_ms": elapsed,
        "transcript": transcript_text,
        "error": error_detail,
    }
