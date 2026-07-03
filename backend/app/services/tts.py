from openai import AzureOpenAI

from app.config import settings
from app.services.usage_logging import elapsed_ms, log_usage, now_ms, text_stats

_client = AzureOpenAI(
    azure_endpoint=settings.AZURE_SPEECH_ENDPOINT,
    api_key=settings.AZURE_SPEECH_API_KEY,
    api_version=settings.AZURE_SPEECH_API_VERSION,
)


def text_to_audio(text: str, voice: str = "alloy") -> bytes:
    start = now_ms()
    stats = text_stats(text)
    try:
        response = _client.audio.speech.create(
            model=settings.AZURE_TTS_DEPLOYMENT,
            voice=voice,
            input=text,
            response_format="mp3",
        )
        audio = response.read()
        log_usage(
            "tts",
            provider="azure_openai",
            deployment=settings.AZURE_TTS_DEPLOYMENT,
            voice=voice,
            input_char_count=stats["char_count"],
            estimated_input_tokens=stats["estimated_tokens"],
            input_snippet=stats["snippet"],
            output_bytes=len(audio),
            elapsed_ms=elapsed_ms(start),
        )
        return audio
    except Exception:
        log_usage(
            "tts_error",
            provider="azure_openai",
            deployment=settings.AZURE_TTS_DEPLOYMENT,
            voice=voice,
            input_char_count=stats["char_count"],
            estimated_input_tokens=stats["estimated_tokens"],
            input_snippet=stats["snippet"],
            elapsed_ms=elapsed_ms(start),
        )
        raise
