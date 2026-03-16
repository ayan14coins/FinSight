from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_app_key
from app.db import get_db_session
from app.models import Budget
from app.schemas import BudgetIn, BudgetOut

router = APIRouter(prefix="/budgets", tags=["budgets"], dependencies=[Depends(require_app_key)])


def _validate_uuid(value: str, label: str = "ID") -> str:
    try:
        uuid.UUID(value)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid {label}: {value!r}")
    return value


def _budget_to_out(b: Budget) -> BudgetOut:
    return BudgetOut(
        id=str(b.id),
        category=b.category,
        limit=float(b.limit_amount),
        month=b.month,
    )


@router.get("", response_model=List[BudgetOut])
async def list_budgets(
    session: AsyncSession = Depends(get_db_session),
    month: str | None = Query(None, description="Filter by month (yyyy-MM)"),
) -> List[BudgetOut]:
    q = select(Budget).where(Budget.user_id == "me")
    if month:
        q = q.where(Budget.month == month)
    q = q.order_by(Budget.month.desc(), Budget.category)
    rows = (await session.execute(q)).scalars().all()
    return [_budget_to_out(b) for b in rows]


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
async def upsert_budget(
    payload: BudgetIn,
    session: AsyncSession = Depends(get_db_session),
) -> BudgetOut:
    # Upsert: if a budget already exists for this category + month, update it.
    q = select(Budget).where(
        Budget.user_id == "me",
        Budget.category == payload.category,
        Budget.month == payload.month,
    )
    existing = (await session.execute(q)).scalar_one_or_none()
    if existing:
        existing.limit_amount = payload.limit
        await session.commit()
        await session.refresh(existing)
        return _budget_to_out(existing)

    b = Budget(
        user_id="me",
        category=payload.category,
        month=payload.month,
        limit_amount=payload.limit,
    )
    session.add(b)
    await session.commit()
    await session.refresh(b)
    return _budget_to_out(b)


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT, response_model=None, response_class=Response)
async def delete_budget(
    budget_id: str,
    session: AsyncSession = Depends(get_db_session),
):
    _validate_uuid(budget_id, "budget ID")
    b = await session.get(Budget, budget_id)
    if not b or b.user_id != "me":
        raise HTTPException(status_code=404, detail="Budget not found")
    await session.delete(b)
    await session.commit()
