from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import require_app_key
from app.db import get_db_session
from app.models import Account
from app.schemas import AccountIn, AccountOut

router = APIRouter(prefix="/accounts", tags=["accounts"], dependencies=[Depends(require_app_key)])


def _validate_uuid(value: str, label: str = "ID") -> str:
    try:
        uuid.UUID(value)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid {label}: {value!r}")
    return value


def _acc_to_out(a: Account) -> AccountOut:
    return AccountOut(
        id=str(a.id),
        name=a.name,
        type=a.type,
        balance=float(a.balance),
        lastUpdated=a.last_updated.isoformat() if a.last_updated else "",
    )


@router.get("", response_model=List[AccountOut])
async def list_accounts(
    session: AsyncSession = Depends(get_db_session),
) -> List[AccountOut]:
    q = select(Account).where(Account.user_id == "me").order_by(Account.name)
    rows = (await session.execute(q)).scalars().all()
    return [_acc_to_out(a) for a in rows]


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
async def add_account(
    payload: AccountIn,
    session: AsyncSession = Depends(get_db_session),
) -> AccountOut:
    a = Account(
        user_id="me",
        name=payload.name,
        type=payload.type,
        balance=payload.balance,
    )
    session.add(a)
    await session.commit()
    await session.refresh(a)
    return _acc_to_out(a)


@router.put("/{account_id}", response_model=AccountOut)
async def update_account(
    account_id: str,
    payload: AccountIn,
    session: AsyncSession = Depends(get_db_session),
) -> AccountOut:
    _validate_uuid(account_id, "account ID")
    a = await session.get(Account, account_id)
    if not a or a.user_id != "me":
        raise HTTPException(status_code=404, detail="Account not found")
    a.name = payload.name
    a.type = payload.type
    a.balance = payload.balance
    await session.commit()
    await session.refresh(a)
    return _acc_to_out(a)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT, response_model=None, response_class=Response)
async def delete_account(
    account_id: str,
    session: AsyncSession = Depends(get_db_session),
):
    _validate_uuid(account_id, "account ID")
    a = await session.get(Account, account_id)
    if not a or a.user_id != "me":
        raise HTTPException(status_code=404, detail="Account not found")
    await session.delete(a)
    await session.commit()
