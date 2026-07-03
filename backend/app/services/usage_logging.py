import logging
import math
import time
import json
from typing import Any

logger = logging.getLogger("app.ai_usage")
logger.setLevel(logging.INFO)


def now_ms() -> float:
    return time.perf_counter()


def elapsed_ms(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)


def text_stats(text: str | None, *, snippet_len: int = 160) -> dict[str, Any]:
    value = text or ""
    normalized = " ".join(value.split())
    if len(normalized) <= snippet_len:
        snippet = normalized
    else:
        half = max(20, snippet_len // 2)
        snippet = f"{normalized[:half]} ... {normalized[-half:]}"

    return {
        "char_count": len(value),
        "estimated_tokens": estimate_text_tokens(value),
        "snippet": snippet,
    }


def estimate_text_tokens(text: str | None) -> int:
    value = text or ""
    if not value:
        return 0
    return max(1, math.ceil(len(value) / 4))


def log_usage(operation: str, **fields: Any) -> None:
    safe_fields = {"operation": operation, **{key: value for key, value in fields.items() if value is not None}}
    logger.info("ai_usage %s", json.dumps(safe_fields, default=str))
