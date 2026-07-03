import io
import logging

from openai import AzureOpenAI

from app.config import settings
from app.services.usage_logging import elapsed_ms, log_usage, now_ms, text_stats

logger = logging.getLogger(__name__)

_client = AzureOpenAI(
    azure_endpoint=settings.AZURE_SPEECH_ENDPOINT,
    api_key=settings.AZURE_SPEECH_API_KEY,
    api_version=settings.AZURE_SPEECH_API_VERSION,
)

SUPPORTED_FORMATS = {"webm", "mp4", "ogg", "wav", "mp3", "m4a", "flac"}


def transcribe(audio_bytes: bytes, filename: str = "audio.webm") -> str:
    start = now_ms()
    ext = filename.rsplit(".", 1)[-1].lower()
    if ext not in SUPPORTED_FORMATS:
        filename = "audio.webm"
        ext = "webm"

    buf = io.BytesIO(audio_bytes)
    buf.name = filename

    try:
        transcript = _client.audio.transcriptions.create(
            model=settings.AZURE_STT_DEPLOYMENT,
            file=buf,
            response_format="text",
        )
        # SDK returns a plain string when response_format="text"
        text = transcript if isinstance(transcript, str) else transcript.text
        stats = text_stats(text)
        log_usage(
            "stt",
            provider="azure_openai",
            deployment=settings.AZURE_STT_DEPLOYMENT,
            filename=filename,
            audio_format=ext,
            audio_bytes=len(audio_bytes),
            transcript_char_count=stats["char_count"],
            estimated_transcript_tokens=stats["estimated_tokens"],
            transcript_snippet=stats["snippet"],
            elapsed_ms=elapsed_ms(start),
        )
        return text
    except Exception as err:
        logger.error(
            "STT failed (%s: %s) | endpoint=%s deployment=%s filename=%s bytes=%d",
            type(err).__name__, err,
            settings.AZURE_SPEECH_ENDPOINT, settings.AZURE_STT_DEPLOYMENT,
            filename, len(audio_bytes),
        )
        log_usage(
            "stt_error",
            provider="azure_openai",
            deployment=settings.AZURE_STT_DEPLOYMENT,
            filename=filename,
            audio_format=ext,
            audio_bytes=len(audio_bytes),
            elapsed_ms=elapsed_ms(start),
            error=str(err),
        )
        raise
