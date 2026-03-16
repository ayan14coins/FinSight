from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_app_key
from app.db import get_db_session
from app.schemas import DashboardSnapshotOut
from app.services.redis_cache import get_redis, redis_get_json, redis_set_json
from app.services.snapshot import build_dashboard_snapshot

router = APIRouter(prefix="/dashboard", tags=["dashboard"], dependencies=[Depends(require_app_key)])


@router.get("/snapshot", response_model=DashboardSnapshotOut)
async def get_snapshot(session: AsyncSession = Depends(get_db_session)) -> DashboardSnapshotOut:
    redis_client = get_redis()
    key = "dashboard:snapshot:me"
    cached = await redis_get_json(redis_client, key)
    if cached is None:
        snapshot = await build_dashboard_snapshot(session, user_id="me")
        await redis_set_json(redis_client, key, snapshot, ttl_seconds=3600)
    else:
        snapshot = cached
    return DashboardSnapshotOut(user_id="me", period="all", snapshot=snapshot)


@router.post("/refresh", response_model=DashboardSnapshotOut)
async def refresh_snapshot(session: AsyncSession = Depends(get_db_session)) -> DashboardSnapshotOut:
    redis_client = get_redis()
    key = "dashboard:snapshot:me"
    snapshot = await build_dashboard_snapshot(session, user_id="me")
    await redis_set_json(redis_client, key, snapshot, ttl_seconds=3600)
    return DashboardSnapshotOut(user_id="me", period="all", snapshot=snapshot)
