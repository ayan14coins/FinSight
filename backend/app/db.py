from __future__ import annotations

import ssl
from functools import lru_cache
from typing import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings


def _to_async_database_url(url: str) -> str:
    """Supabase commonly provides postgresql://... (sync driver). We need asyncpg."""
    if url.startswith("postgresql+asyncpg://"):
        pass
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    return url


def _make_ssl_context() -> ssl.SSLContext:
    """Create an SSL context for asyncpg (Supabase requires SSL).
    Supabase pooler uses a self-signed cert chain so we must skip
    hostname / CA verification while still encrypting the wire."""
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


@lru_cache
def get_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        _to_async_database_url(settings.database_url),
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        connect_args={"ssl": _make_ssl_context()},
    )


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    engine = get_engine()
    return async_sessionmaker(engine, expire_on_commit=False)


async def get_db_session() -> AsyncIterator[AsyncSession]:
    factory = get_sessionmaker()
    async with factory() as session:
        yield session
