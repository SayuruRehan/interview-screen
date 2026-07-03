import json
import logging
import re

from app.config import settings
from app.services.eval_templates import get_template
from app.services.usage_logging import elapsed_ms, log_usage, now_ms, text_stats

logger = logging.getLogger(__name__)


def _complete(system: str, user: str) -> tuple[str, object | None]:
    """
    Send a chat completion request to whichever provider is configured via EVAL_PROVIDER.
    Returns (response_text, usage_object). Usage shape differs per provider.
    """
    provider = settings.EVAL_PROVIDER

    if provider == "anthropic":
        import anthropic as _sdk
        client = _sdk.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
        resp = client.messages.create(
            model=settings.EVAL_MODEL,
            max_tokens=1024,
            system=system,
            messages=[{"role": "user", "content": user}],
            temperature=0.2,
        )
        return resp.content[0].text, resp.usage

    from openai import AzureOpenAI, OpenAI

    if provider == "gemini":
        client = OpenAI(
            api_key=settings.GEMINI_API_KEY,
            base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
        )
        model = settings.EVAL_MODEL
    elif provider == "openai":
        client = OpenAI(api_key=settings.OPENAI_API_KEY)
        model = settings.EVAL_MODEL
    else:  # azure (default)
        client = AzureOpenAI(
            azure_endpoint=settings.AZURE_EVAL_ENDPOINT,
            api_key=settings.AZURE_EVAL_API_KEY,
            api_version=settings.AZURE_EVAL_API_VERSION,
        )
        model = settings.AZURE_EVAL_DEPLOYMENT

    resp = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=0.2,
    )
    return resp.choices[0].message.content.strip(), resp.usage


def _usage_tokens(usage: object | None) -> dict:
    """Normalise usage objects from different SDKs to a common dict."""
    if usage is None:
        return {}
    # OpenAI / Azure: prompt_tokens, completion_tokens, total_tokens
    # Anthropic:      input_tokens,  output_tokens
    return {
        "prompt_tokens": getattr(usage, "prompt_tokens", None) or getattr(usage, "input_tokens", None),
        "completion_tokens": getattr(usage, "completion_tokens", None) or getattr(usage, "output_tokens", None),
        "total_tokens": getattr(usage, "total_tokens", None),
    }


def _parse(raw: str) -> dict:
    """Strip markdown code fences then parse JSON."""
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip(), flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned.strip())
    return json.loads(cleaned.strip())


_NO_ANSWER = {
    "score": 0,
    "reasoning": "No answer was provided for this question — it was skipped or not recorded.",
    "language_score": None,
    "language_assessment": None,
    "strengths": [],
    "weaknesses": ["Question was not answered"],
    "skipped": True,
}


def score_answer(
    job_title: str,
    job_description: str,
    question_text: str,
    transcript: str,
    resume_text: str | None = None,  # intentionally unused — scores are interview-only
) -> dict:
    if not transcript or not transcript.strip():
        return _NO_ANSWER

    start = now_ms()
    template = get_template(job_title)

    system = (
        f"You are a senior interviewer evaluating a candidate for a {template.role_label}. "
        "Respond ONLY with a raw JSON object — no markdown, no code fences, no explanation."
    )

    prompt = f"""Role: {job_title}
Job Description: {job_description}

Interview Question: {question_text}
Candidate's Answer (transcribed from voice): {transcript}

Note: This is a voice interview transcript — minor informal phrasing is expected. Evaluate technical substance, not surface polish.

{template.scoring_criteria}

Return ONLY this JSON object with no extra text:
{{
  "score": <int 1-10>,
  "reasoning": "<2-3 sentences referencing specific things the candidate said>",
  "language_score": <int 1-10>,
  "language_assessment": "<1 sentence: CEFR B2+/C1 assessment — coherence, vocabulary, structure>",
  "strengths": ["<specific observed strength>", "<specific observed strength>"],
  "weaknesses": ["<specific gap or area to probe further>"]
}}"""

    try:
        raw, usage = _complete(system, prompt)
    except Exception:
        prompt_stats = text_stats(prompt)
        log_usage(
            "evaluation_score_error",
            provider=settings.EVAL_PROVIDER,
            deployment=settings.AZURE_EVAL_DEPLOYMENT,
            prompt_char_count=prompt_stats["char_count"],
            estimated_prompt_tokens=prompt_stats["estimated_tokens"],
            elapsed_ms=elapsed_ms(start),
        )
        raise

    tokens = _usage_tokens(usage)
    output_stats = text_stats(raw)
    log_usage(
        "evaluation_score",
        provider=settings.EVAL_PROVIDER,
        deployment=settings.AZURE_EVAL_DEPLOYMENT,
        **tokens,
        output_char_count=output_stats["char_count"],
        output_snippet=output_stats["snippet"],
        elapsed_ms=elapsed_ms(start),
    )
    try:
        return _parse(raw)
    except (json.JSONDecodeError, Exception):
        logger.warning("Failed to parse per-question eval JSON: %s", raw)
        return {"score": None, "reasoning": raw}


def overall_fit(
    job_title: str,
    job_description: str,
    scored_questions: list[dict],
    resume_text: str | None = None,  # intentionally unused — overall fit is interview-only
) -> dict:
    start = now_ms()
    template = get_template(job_title)

    system = (
        f"You are a senior hiring manager assessing a candidate for a {template.role_label}. "
        "Respond ONLY with a raw JSON object — no markdown, no code fences, no explanation."
    )

    qa_block = "\n\n".join(
        f"Q: {item['question']}\nScore: {item['score']}/10\nReasoning: {item['reasoning']}"
        for item in scored_questions
    )

    prompt = f"""Role: {job_title}
Job Description: {job_description}

Candidate Interview Results:
{qa_block}

{template.fit_definitions}

In your assessment:
- Reference specific answers or patterns you observed across questions
- Note any standout strengths or clear gaps
- Write for a hiring manager deciding whether to move forward
- Be direct and specific, not generic

Return ONLY this JSON object with no extra text:
{{
  "overall_fit": "strong" | "maybe" | "not_a_fit",
  "executive_summary": "<4-6 sentence scannable summary for a hiring manager — what stands out, key observations, action recommendation>",
  "global_scores": {{
    "language_communication": <int 1-10>,
    "logical_reasoning": <int 1-10>,
    "attitude_mindset": <int 1-10>,
    "adaptability": <int 1-10>
  }},
  "recommendation": "<1-2 sentence direct hiring action recommendation>"
}}"""

    try:
        raw, usage = _complete(system, prompt)
    except Exception:
        prompt_stats = text_stats(prompt)
        log_usage(
            "evaluation_overall_error",
            provider=settings.EVAL_PROVIDER,
            deployment=settings.AZURE_EVAL_DEPLOYMENT,
            prompt_char_count=prompt_stats["char_count"],
            estimated_prompt_tokens=prompt_stats["estimated_tokens"],
            elapsed_ms=elapsed_ms(start),
        )
        raise

    tokens = _usage_tokens(usage)
    output_stats = text_stats(raw)
    log_usage(
        "evaluation_overall",
        provider=settings.EVAL_PROVIDER,
        deployment=settings.AZURE_EVAL_DEPLOYMENT,
        **tokens,
        output_char_count=output_stats["char_count"],
        output_snippet=output_stats["snippet"],
        elapsed_ms=elapsed_ms(start),
    )
    try:
        return _parse(raw)
    except (json.JSONDecodeError, Exception):
        logger.warning("Failed to parse overall fit JSON: %s", raw)
        return {"overall_fit": None, "recommendation": raw}


def resume_alignment_check(
    job_title: str,
    job_description: str,
    scored_questions: list[dict],
    resume_text: str,
) -> dict:
    """
    Separate analysis that cross-references resume claims against interview performance.
    Does NOT affect question scores or overall_fit — this is displayed as a standalone section.
    Returns: { probable_score, alignment_summary, matches, gaps }
    """
    start = now_ms()

    system = (
        "You are a talent analyst comparing a candidate's resume against their live interview performance. "
        "Respond ONLY with a raw JSON object — no markdown, no code fences, no explanation."
    )

    qa_block = "\n\n".join(
        f"Q: {item['question']}\nInterview Score: {item['score']}/10\nObservation: {item['reasoning']}"
        for item in scored_questions
    )

    prompt = f"""Role: {job_title}
Job Description: {job_description}

Candidate Resume:
{resume_text}

Interview Performance:
{qa_block}

Compare what the resume claims against what the candidate actually demonstrated in the interview.
Be specific: cite resume claims and interview observations by name.

Return ONLY this JSON object with no extra text:
{{
  "probable_score": <int 1-10 — your estimate of true ability based on both resume and interview combined>,
  "alignment_summary": "<3-4 sentences: overall verdict on how well the resume matches the interview performance>",
  "matches": ["<specific claim from resume that was confirmed by interview>", "<another match>"],
  "gaps": ["<specific claim from resume that was NOT demonstrated or contradicted in interview>", "<another gap>"]
}}"""

    try:
        raw, usage = _complete(system, prompt)
    except Exception:
        prompt_stats = text_stats(prompt)
        log_usage(
            "resume_alignment_error",
            provider=settings.EVAL_PROVIDER,
            deployment=settings.AZURE_EVAL_DEPLOYMENT,
            prompt_char_count=prompt_stats["char_count"],
            estimated_prompt_tokens=prompt_stats["estimated_tokens"],
            elapsed_ms=elapsed_ms(start),
        )
        raise

    tokens = _usage_tokens(usage)
    output_stats = text_stats(raw)
    log_usage(
        "resume_alignment",
        provider=settings.EVAL_PROVIDER,
        deployment=settings.AZURE_EVAL_DEPLOYMENT,
        **tokens,
        output_char_count=output_stats["char_count"],
        output_snippet=output_stats["snippet"],
        elapsed_ms=elapsed_ms(start),
    )
    try:
        return _parse(raw)
    except (json.JSONDecodeError, Exception):
        logger.warning("Failed to parse resume alignment JSON: %s", raw)
        return {"probable_score": None, "alignment_summary": raw, "matches": [], "gaps": []}
