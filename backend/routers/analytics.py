from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends

from database import DocumentSession, get_db
from models.invoice import Invoice
from models.user import User
from schemas.invoice import InvoiceResponse
from services.validation_service import to_decimal
from utils.security import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


def _invoice_month(inv: Invoice) -> str:
    if inv.invoice_date and len(inv.invoice_date) >= 7:
        return inv.invoice_date[:7]
    return inv.created_at.strftime("%Y-%m")


def _prev_month(ym: str) -> str:
    year, month = map(int, ym.split("-"))
    if month == 1:
        return f"{year - 1:04d}-12"
    return f"{year:04d}-{month - 1:02d}"


@router.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = (
        db.query(Invoice)
        .filter(Invoice.user_id == current_user.id)
        .order_by(Invoice.created_at.desc())
        .all()
    )

    current_ym = datetime.now(timezone.utc).strftime("%Y-%m")
    total_expenses = Decimal("0.00")
    monthly_expenses = Decimal("0.00")
    paid_amount = Decimal("0.00")
    pending_amount = Decimal("0.00")

    cat_totals: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    monthly_totals: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    payment_stats: dict[str, dict] = {
        "paid": {"count": 0, "total": Decimal("0.00")},
        "pending": {"count": 0, "total": Decimal("0.00")},
        "overdue": {"count": 0, "total": Decimal("0.00")},
    }

    pending_review_count = 0
    pending_payment_count = 0
    validation_error_count = 0

    for inv in invoices:
        amt = to_decimal(inv.total_amount)
        ym = _invoice_month(inv)
        total_expenses += amt
        monthly_totals[ym] += amt
        if ym == current_ym:
            monthly_expenses += amt

        if inv.payment_status == "paid":
            paid_amount += amt
        else:
            pending_amount += amt
            pending_payment_count += 1

        if not inv.is_confirmed:
            pending_review_count += 1
        if inv.validation_status == "error":
            validation_error_count += 1

        cat_totals[inv.category or "Other"] += amt
        st = inv.payment_status if inv.payment_status in payment_stats else "pending"
        payment_stats[st]["count"] += 1
        payment_stats[st]["total"] += amt

    category_breakdown = [
        {"category": k, "total": float(v)}
        for k, v in sorted(cat_totals.items(), key=lambda x: x[1], reverse=True)
    ]
    monthly_spending = [
        {"month": k, "total": float(v)} for k, v in sorted(monthly_totals.items())
    ]
    payment_overview = [
        {"status": st, "count": info["count"], "total": float(info["total"])}
        for st, info in payment_stats.items()
    ]

    pending_approvals = [
        InvoiceResponse.model_validate(inv).model_dump()
        for inv in invoices
        if inv.payment_status != "paid"
    ][:5]

    return {
        "active_users": db.query(User).filter(User.is_active.is_(True)).count(),
        "total_invoices": len(invoices),
        "total_expenses": float(total_expenses),
        "monthly_expenses": float(monthly_expenses),
        "paid_amount": float(paid_amount),
        "pending_amount": float(pending_amount),
        "pending_review_count": pending_review_count,
        "pending_payment_count": pending_payment_count,
        "validation_error_count": validation_error_count,
        "recent_invoices": [
            InvoiceResponse.model_validate(inv).model_dump() for inv in invoices[:6]
        ],
        "pending_approvals": pending_approvals,
        "category_breakdown": category_breakdown,
        "monthly_spending": monthly_spending,
        "payment_status_overview": payment_overview,
    }


@router.get("/overview")
def get_analytics_overview(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = db.query(Invoice).filter(Invoice.user_id == current_user.id).all()
    current_ym = datetime.now(timezone.utc).strftime("%Y-%m")
    prev_ym = _prev_month(current_ym)

    total_spending = Decimal("0.00")
    monthly_expenses = Decimal("0.00")
    prev_month_expenses = Decimal("0.00")
    paid_total = Decimal("0.00")
    pending_total = Decimal("0.00")
    overdue_total = Decimal("0.00")

    cat_map: dict[str, dict] = defaultdict(lambda: {"count": 0, "total": Decimal("0.00")})
    vendor_map: dict[str, dict] = defaultdict(
        lambda: {"count": 0, "total": Decimal("0.00"), "paid": Decimal("0.00")}
    )
    month_map: dict[str, dict] = defaultdict(
        lambda: {"paid": Decimal("0.00"), "pending": Decimal("0.00"), "total": Decimal("0.00")}
    )

    for inv in invoices:
        amt = to_decimal(inv.total_amount)
        ym = _invoice_month(inv)
        total_spending += amt

        if ym == current_ym:
            monthly_expenses += amt
        elif ym == prev_ym:
            prev_month_expenses += amt

        if inv.payment_status == "paid":
            paid_total += amt
            month_map[ym]["paid"] += amt
        elif inv.payment_status == "overdue":
            overdue_total += amt
            month_map[ym]["pending"] += amt
        else:
            pending_total += amt
            month_map[ym]["pending"] += amt
        month_map[ym]["total"] += amt

        cat = inv.category or "Other"
        cat_map[cat]["count"] += 1
        cat_map[cat]["total"] += amt

        vendor = (inv.vendor_name or "Unknown Vendor").strip()
        vendor_map[vendor]["count"] += 1
        vendor_map[vendor]["total"] += amt
        if inv.payment_status == "paid":
            vendor_map[vendor]["paid"] += amt

    if prev_month_expenses > Decimal("0.00"):
        mom_pct = float(
            ((monthly_expenses - prev_month_expenses) / prev_month_expenses) * Decimal("100")
        )
    else:
        mom_pct = 100.0 if monthly_expenses > Decimal("0.00") else 0.0

    category_expenses = [
        {"category": k, "count": v["count"], "total": float(v["total"])}
        for k, v in sorted(cat_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    vendor_spending = [
        {
            "vendor": k,
            "count": v["count"],
            "total": float(v["total"]),
            "paid": float(v["paid"]),
        }
        for k, v in sorted(vendor_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    monthly_comparison = [
        {
            "month": k,
            "paid": float(v["paid"]),
            "pending": float(v["pending"]),
            "total": float(v["total"]),
        }
        for k, v in sorted(month_map.items())
    ]

    return {
        "total_spending": float(total_spending),
        "monthly_expenses": float(monthly_expenses),
        "previous_month_expenses": float(prev_month_expenses),
        "month_over_month_change_pct": round(mom_pct, 2),
        "highest_category": category_expenses[0] if category_expenses else None,
        "paid_vs_pending": {
            "paid": float(paid_total),
            "pending": float(pending_total),
            "overdue": float(overdue_total),
        },
        "category_expenses": category_expenses,
        "vendor_spending": vendor_spending,
        "monthly_comparison": monthly_comparison,
    }


@router.get("/categories")
def get_category_breakdown(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = db.query(Invoice).filter(Invoice.user_id == current_user.id).all()
    cat_map: dict[str, dict] = defaultdict(lambda: {"count": 0, "total": Decimal("0.00")})
    for inv in invoices:
        cat = inv.category or "Other"
        cat_map[cat]["count"] += 1
        cat_map[cat]["total"] += to_decimal(inv.total_amount)
    return [
        {"category": k, "count": v["count"], "total": float(v["total"])}
        for k, v in sorted(cat_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]


@router.get("/vendors")
def get_vendor_breakdown(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = db.query(Invoice).filter(Invoice.user_id == current_user.id).all()
    vendor_map: dict[str, dict] = defaultdict(lambda: {"count": 0, "total": Decimal("0.00")})
    for inv in invoices:
        vendor = (inv.vendor_name or "Unknown Vendor").strip()
        vendor_map[vendor]["count"] += 1
        vendor_map[vendor]["total"] += to_decimal(inv.total_amount)
    return [
        {"vendor": k, "count": v["count"], "total": float(v["total"])}
        for k, v in sorted(vendor_map.items(), key=lambda x: x[1]["total"], reverse=True)
    ]
