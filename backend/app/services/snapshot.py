from __future__ import annotations

from datetime import date
from typing import Any, Dict, List

from sqlalchemy import case, func, select, extract
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Account, Transaction


async def build_dashboard_snapshot(session: AsyncSession, user_id: str = "me") -> Dict[str, Any]:
    """
    Builds a complete dashboard snapshot that covers every chart the frontend renders:
      1. totals  — income / expense / net
      2. net_worth — assets / liabilities / net
      3. by_category — spending donut (PieChart)
      4. monthly_trend — income vs expense per month (LineChart)
      5. monthly_expense — expense-only per month (kept for legacy)
      6. savings_rate — savings-rate % per month (AreaChart)
      7. by_day_of_week — spending per weekday (BarChart)
      8. mean_median_by_category — per-category mean & median (BarChart)
      9. overall_mean_median — overall mean & median for income & spending (BarChart)
    """

    # ── 1. Totals ────────────────────────────────────────────────────────────
    income_q = select(func.coalesce(func.sum(Transaction.amount), 0)).where(
        Transaction.user_id == user_id, Transaction.txn_type == "credit"
    )
    expense_q = select(func.coalesce(func.sum(Transaction.amount), 0)).where(
        Transaction.user_id == user_id, Transaction.txn_type == "debit"
    )
    income = float((await session.execute(income_q)).scalar_one())
    expense = float((await session.execute(expense_q)).scalar_one())

    # ── 2. Net worth (from accounts) ────────────────────────────────────────
    assets_q = select(func.coalesce(func.sum(Account.balance), 0)).where(
        Account.user_id == user_id, Account.type != "liability"
    )
    liabilities_q = select(func.coalesce(func.sum(Account.balance), 0)).where(
        Account.user_id == user_id, Account.type == "liability"
    )
    assets = float((await session.execute(assets_q)).scalar_one())
    liabilities = float((await session.execute(liabilities_q)).scalar_one())

    # ── 3. Spending by category (donut) ──────────────────────────────────────
    by_category_q = (
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0))
        .where(Transaction.user_id == user_id, Transaction.txn_type == "debit")
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    )
    by_category_rows = (await session.execute(by_category_q)).all()
    by_category = [{"category": c or "other", "amount": float(a)} for c, a in by_category_rows]

    # ── 4. Monthly income & expense trend (last 12 months) ──────────────────
    month_col = func.date_trunc("month", Transaction.date).label("month")
    monthly_trend_q = (
        select(
            month_col,
            func.coalesce(func.sum(case((Transaction.txn_type == "credit", Transaction.amount))), 0).label("income"),
            func.coalesce(func.sum(case((Transaction.txn_type == "debit", Transaction.amount))), 0).label("expense"),
        )
        .where(Transaction.user_id == user_id)
        .group_by(month_col)
        .order_by(month_col.desc())
        .limit(12)
    )
    trend_rows = (await session.execute(monthly_trend_q)).all()
    monthly_trend: List[Dict[str, Any]] = []
    monthly_expense: List[Dict[str, Any]] = []
    savings_rate: List[Dict[str, Any]] = []
    for m, inc, exp in reversed(trend_rows):
        month_str = (m.date() if hasattr(m, "date") else m).isoformat() if m else date.today().isoformat()
        inc_f, exp_f = float(inc), float(exp)
        monthly_trend.append({"month": month_str, "income": inc_f, "expense": exp_f})
        monthly_expense.append({"month": month_str, "amount": exp_f})
        rate = round(((inc_f - exp_f) / inc_f) * 100) if inc_f > 0 else 0
        savings_rate.append({"month": month_str, "rate": rate})

    # ── 5. Spending by day of week ───────────────────────────────────────────
    dow_col = extract("isodow", Transaction.date).label("dow")  # 1=Mon..7=Sun
    dow_q = (
        select(dow_col, func.coalesce(func.sum(Transaction.amount), 0))
        .where(Transaction.user_id == user_id, Transaction.txn_type == "debit")
        .group_by(dow_col)
        .order_by(dow_col)
    )
    dow_rows = (await session.execute(dow_q)).all()
    dow_names = {1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 7: "Sun"}
    dow_map = {int(d): float(a) for d, a in dow_rows}
    by_day_of_week = [{"day": dow_names[i], "amount": round(dow_map.get(i, 0))} for i in range(1, 8)]

    # ── 6. Mean & median per category (debit only) ──────────────────────────
    # We need individual amounts → fetch all debit amounts grouped by category.
    cat_amounts_q = (
        select(Transaction.category, Transaction.amount)
        .where(Transaction.user_id == user_id, Transaction.txn_type == "debit")
        .order_by(Transaction.category)
    )
    cat_rows = (await session.execute(cat_amounts_q)).all()
    cat_buckets: Dict[str, List[float]] = {}
    for cat, amt in cat_rows:
        cat_buckets.setdefault(cat or "other", []).append(float(amt))

    mean_median_by_cat: List[Dict[str, Any]] = []
    for cat, amounts in sorted(cat_buckets.items(), key=lambda x: -sum(x[1])):
        arr = sorted(amounts)
        mean = sum(arr) / len(arr)
        mid = len(arr) // 2
        median = arr[mid] if len(arr) % 2 else (arr[mid - 1] + arr[mid]) / 2
        mean_median_by_cat.append({"category": cat, "mean": round(mean), "median": round(median)})

    # ── 7. Overall mean & median (income + expense) ──────────────────────────
    all_expenses = [float(a) for _, a in cat_rows]
    income_amounts_q = (
        select(Transaction.amount)
        .where(Transaction.user_id == user_id, Transaction.txn_type == "credit")
    )
    all_incomes = [float(r[0]) for r in (await session.execute(income_amounts_q)).all()]

    def _stats(arr: List[float]) -> Dict[str, int]:
        if not arr:
            return {"mean": 0, "median": 0}
        s = sorted(arr)
        mean = sum(s) / len(s)
        mid = len(s) // 2
        median = s[mid] if len(s) % 2 else (s[mid - 1] + s[mid]) / 2
        return {"mean": round(mean), "median": round(median)}

    overall_mean_median = [
        {"label": "Spending", **_stats(all_expenses)},
        {"label": "Income", **_stats(all_incomes)},
    ]

    return {
        "totals": {"income": income, "expense": expense, "net": income - expense},
        "net_worth": {"assets": assets, "liabilities": liabilities, "net": assets - liabilities},
        "by_category": by_category,
        "monthly_trend": monthly_trend,
        "monthly_expense": monthly_expense,
        "savings_rate": savings_rate,
        "by_day_of_week": by_day_of_week,
        "mean_median_by_category": mean_median_by_cat,
        "overall_mean_median": overall_mean_median,
    }
