from __future__ import annotations

import json
from typing import Any, Dict

import httpx

from app.config import get_settings
from app.models import VALID_CATEGORIES
from app.schemas import LlmEnrichment, TransactionExtracted


# Map from common LLM natural-language labels → frontend category keys.
_LABEL_TO_KEY: Dict[str, str] = {
    "food & dining": "food",
    "food": "food",
    "groceries": "food",
    "transport": "transport",
    "fuel": "transport",
    "bills & utilities": "bills",
    "utilities": "bills",
    "subscriptions": "bills",
    "emi/loan": "bills",
    "shopping": "shopping",
    "entertainment": "entertainment",
    "health": "health",
    "healthcare": "health",
    "education": "education",
    "salary": "salary",
    "investment": "investment",
    "transfer": "transfer",
    "transfers": "transfer",
    "atm withdrawal": "transfer",
    "travel": "entertainment",
    "other": "other",
}


def _normalise_category(raw: str) -> str:
    """Map any LLM-returned category string to a valid frontend key."""
    key = raw.strip().lower()
    if key in VALID_CATEGORIES:
        return key
    return _LABEL_TO_KEY.get(key, "other")


async def enrich_with_llm(extracted: TransactionExtracted) -> LlmEnrichment:
    settings = get_settings()
    if not settings.groq_api_key:
        return LlmEnrichment(
            merchant_name=extracted.merchant_raw.strip()[:128],
            category="other",
            confidence=0.0,
            recurring=False,
            anomaly=False,
        )

    system = (
        "You are an assistant that categorizes bank transactions. "
        "Return ONLY valid JSON with keys: merchant_name, category, confidence, recurring, anomaly. "
        f"Allowed category values (use these exact strings): {', '.join(VALID_CATEGORIES)}. "
        "confidence must be a number 0..1."
    )
    user_payload = {
        "merchant_raw": extracted.merchant_raw,
        "amount": extracted.amount,
        "type": extracted.type,
        "date": extracted.date,
        "source": extracted.source,
    }

    body: Dict[str, Any] = {
        "model": settings.groq_model,
        "temperature": 0,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": json.dumps(user_payload)},
        ],
        "response_format": {"type": "json_object"},
    }

    headers = {
        "Authorization": f"Bearer {settings.groq_api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post("https://api.groq.com/openai/v1/chat/completions", json=body, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    content = data["choices"][0]["message"]["content"]
    result = LlmEnrichment.model_validate_json(content)
    # Normalise category in case LLM returned a label instead of a key.
    result.category = _normalise_category(result.category)
    return result
