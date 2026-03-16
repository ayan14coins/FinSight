from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


# ── Categories (matches frontend types/finance.ts) ──────────────────────────
CategoryType = Literal[
    "food", "transport", "bills", "shopping", "entertainment",
    "health", "education", "salary", "investment", "transfer", "other",
]

TxnTypeStr = Literal["debit", "credit"]


# ── Transactions ─────────────────────────────────────────────────────────────
class TransactionExtracted(BaseModel):
    """Payload from the device (SMS or manual entry)."""
    amount: float = Field(gt=0)
    type: TxnTypeStr
    date: str  # ISO datetime string (e.g. "2026-03-01T14:30:00")
    merchant_raw: str = Field(min_length=1)
    description: str = ""
    source: Literal["sms", "manual"] = "sms"


class TransactionManual(BaseModel):
    """Manual add from the frontend form."""
    amount: float = Field(gt=0)
    type: TxnTypeStr
    category: CategoryType = "other"
    description: str = ""
    merchant: str = ""
    date: str  # ISO datetime string
    source: Literal["sms", "manual"] = "manual"


class TransactionUpdate(BaseModel):
    """Partial update (only non-None fields will be applied)."""
    amount: Optional[float] = None
    type: Optional[TxnTypeStr] = None
    category: Optional[CategoryType] = None
    description: Optional[str] = None
    merchant: Optional[str] = None
    date: Optional[str] = None


class TransactionOut(BaseModel):
    """Matches the frontend Transaction interface exactly."""
    id: str
    amount: float
    type: str           # "debit" | "credit"
    category: str       # frontend Category key
    description: str
    merchant: str
    date: str           # ISO datetime string
    source: str
    # Backend-enriched extras (frontend can ignore or use)
    confidence: float = 0.0
    recurring: bool = False
    anomaly: bool = False


class LlmEnrichment(BaseModel):
    merchant_name: str
    category: CategoryType
    confidence: float = Field(ge=0, le=1)
    recurring: bool = False
    anomaly: bool = False


# ── Budgets ──────────────────────────────────────────────────────────────────
class BudgetIn(BaseModel):
    id: Optional[str] = None  # frontend sends id like "b_food_2026-03"
    category: CategoryType
    limit: float = Field(gt=0)
    month: str  # "yyyy-MM"


class BudgetOut(BaseModel):
    id: str
    category: str
    limit: float
    month: str


# ── Accounts ─────────────────────────────────────────────────────────────────
class AccountIn(BaseModel):
    name: str = Field(min_length=1)
    type: Literal["bank", "cash", "investment", "liability"]
    balance: float = 0


class AccountOut(BaseModel):
    id: str
    name: str
    type: str
    balance: float
    lastUpdated: str  # ISO datetime


# ── Dashboard ────────────────────────────────────────────────────────────────
class DashboardSnapshotOut(BaseModel):
    user_id: str = "me"
    period: str = "all"
    snapshot: dict
