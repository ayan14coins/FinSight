from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

import redis.asyncio as redis

from app.config import get_settings


@lru_cache
def get_redis() -> redis.Redis:
    """Return a singleton async Redis client (connection-pooled internally)."""
    settings = get_settings()
    return redis.from_url(settings.redis_url, decode_responses=True)


async def redis_get_json(client: redis.Redis, key: str) -> Any | None:
    raw = await client.get(key)
    if raw is None:
        return None
    return json.loads(raw)


async def redis_set_json(client: redis.Redis, key: str, value: Any, ttl_seconds: int | None = None) -> None:
    payload = json.dumps(value, separators=(",", ":"), default=str)
    if ttl_seconds:
        await client.setex(key, ttl_seconds, payload)
    else:
        await client.set(key, payload)
