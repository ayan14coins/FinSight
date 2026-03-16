from __future__ import annotations

import uuid
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import Response
from slowapi import Limiter
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_app_key
from app.db import get_db_session
from app.models import SmsParseLog, Transaction
from app.schemas import (
    TransactionExtracted,
    TransactionManual,
    TransactionOut,
    TransactionUpdate,
)
from app.services.llm import enrich_with_llm
from app.services.redis_cache import get_redis

router = APIRouter(prefix="/transactions", tags=["transactions"], dependencies=[Depends(require_app_key)])


def _validate_uuid(value: str, label: str = "ID") -> str:
    """Validate that the string is a valid UUID. Raises 422 if not."""
    try:
        uuid.UUID(value)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid {label}: {value!r}")
    return value


def _txn_to_out(t: Transaction) -> TransactionOut:
    return TransactionOut(
        id=str(t.id),
        amount=float(t.amount),
        type=t.txn_type,
        category=t.category,
        description=t.description,
        merchant=t.merchant,
        date=t.date.isoformat() if t.date else "",
        source=t.source,
        confidence=float(t.confidence),
        recurring=t.recurring,
        anomaly=t.anomaly,
    )


async def _invalidate_snapshot() -> None:
    redis_client = get_redis()
    await redis_client.delete("dashboard:snapshot:me")


# ── SMS ingest (single) — stricter rate limit for LLM calls ────────────────
@router.post("/ingest", response_model=TransactionOut)
async def ingest(
    request: Request,
    payload: TransactionExtracted,
    session: AsyncSession = Depends(get_db_session),
) -> TransactionOut:
    enrichment = None
    parse_status = "success"
    error = None
    try:
        enrichment = await enrich_with_llm(payload)
    except Exception as exc:
        parse_status = "llm_error"
        error = str(exc)

    txn = Transaction(
        user_id="me",
        amount=payload.amount,
        txn_type=payload.type,
        date=datetime.fromisoformat(payload.date),
        merchant_raw=payload.merchant_raw,
        merchant=(enrichment.merchant_name if enrichment else payload.merchant_raw)[:128],
        description=payload.description,
        category=(enrichment.category if enrichment else "other"),
        confidence=float(enrichment.confidence) if enrichment else 0.0,
        recurring=bool(enrichment.recurring) if enrichment else False,
        anomaly=bool(enrichment.anomaly) if enrichment else False,
        source=payload.source,
    )
    session.add(txn)
    session.add(
        SmsParseLog(
            user_id="me",
            extracted=payload.model_dump(mode="json"),
            llm_response=enrichment.model_dump(mode="json") if enrichment else None,
            status=parse_status,
            error=error,
        )
    )
    await session.commit()
    await session.refresh(txn)
    await _invalidate_snapshot()
    return _txn_to_out(txn)


# ── SMS ingest (batch) ───────────────────────────────────────────────────────
@router.post("/ingest-batch", response_model=List[TransactionOut])
async def ingest_batch(
    payloads: List[TransactionExtracted],
    session: AsyncSession = Depends(get_db_session),
) -> List[TransactionOut]:
    results: List[Transaction] = []
    for payload in payloads:
        enrichment = None
        parse_status = "success"
        error = None
        try:
            enrichment = await enrich_with_llm(payload)
        except Exception as exc:
            parse_status = "llm_error"
            error = str(exc)

        txn = Transaction(
            user_id="me",
            amount=payload.amount,
            txn_type=payload.type,
            date=datetime.fromisoformat(payload.date),
            merchant_raw=payload.merchant_raw,
            merchant=(enrichment.merchant_name if enrichment else payload.merchant_raw)[:128],
            description=payload.description,
            category=(enrichment.category if enrichment else "other"),
            confidence=float(enrichment.confidence) if enrichment else 0.0,
            recurring=bool(enrichment.recurring) if enrichment else False,
            anomaly=bool(enrichment.anomaly) if enrichment else False,
            source=payload.source,
        )
        session.add(txn)
        session.add(
            SmsParseLog(
                user_id="me",
                extracted=payload.model_dump(mode="json"),
                llm_response=enrichment.model_dump(mode="json") if enrichment else None,
                status=parse_status,
                error=error,
            )
        )
        results.append(txn)

    await session.commit()
    for txn in results:
        await session.refresh(txn)
    await _invalidate_snapshot()
    return [_txn_to_out(t) for t in results]


# ── Manual add ───────────────────────────────────────────────────────────────
@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
async def add_manual(
    payload: TransactionManual,
    session: AsyncSession = Depends(get_db_session),
) -> TransactionOut:
    txn = Transaction(
        user_id="me",
        amount=payload.amount,
        txn_type=payload.type,
        date=datetime.fromisoformat(payload.date),
        merchant=payload.merchant[:128],
        merchant_raw=payload.merchant,
        description=payload.description,
        category=payload.category,
        confidence=1.0,
        source=payload.source,
    )
    session.add(txn)
    await session.commit()
    await session.refresh(txn)
    await _invalidate_snapshot()
    return _txn_to_out(txn)


# ── List ─────────────────────────────────────────────────────────────────────
@router.get("", response_model=List[TransactionOut])
async def list_transactions(
    session: AsyncSession = Depends(get_db_session),
    limit: int = Query(500, le=5000),
    offset: int = Query(0, ge=0),
) -> List[TransactionOut]:
    q = (
        select(Transaction)
        .where(Transaction.user_id == "me")
        .order_by(Transaction.date.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = (await session.execute(q)).scalars().all()
    return [_txn_to_out(t) for t in rows]


# ── Update ───────────────────────────────────────────────────────────────────
@router.put("/{txn_id}", response_model=TransactionOut)
async def update_transaction(
    txn_id: str,
    payload: TransactionUpdate,
    session: AsyncSession = Depends(get_db_session),
) -> TransactionOut:
    _validate_uuid(txn_id, "transaction ID")
    txn = await session.get(Transaction, txn_id)
    if not txn or txn.user_id != "me":
        raise HTTPException(status_code=404, detail="Transaction not found")

    if payload.amount is not None:
        txn.amount = payload.amount
    if payload.type is not None:
        txn.txn_type = payload.type
    if payload.category is not None:
        txn.category = payload.category
    if payload.description is not None:
        txn.description = payload.description
    if payload.merchant is not None:
        txn.merchant = payload.merchant
    if payload.date is not None:
        txn.date = datetime.fromisoformat(payload.date)

    await session.commit()
    await session.refresh(txn)
    await _invalidate_snapshot()
    return _txn_to_out(txn)


# ── Delete ───────────────────────────────────────────────────────────────────
@router.delete("/{txn_id}", status_code=status.HTTP_204_NO_CONTENT, response_model=None, response_class=Response)
async def delete_transaction(
    txn_id: str,
    session: AsyncSession = Depends(get_db_session),
):
    _validate_uuid(txn_id, "transaction ID")
    txn = await session.get(Transaction, txn_id)
    if not txn or txn.user_id != "me":
        raise HTTPException(status_code=404, detail="Transaction not found")
    await session.delete(txn)
    await session.commit()
    await _invalidate_snapshot()
