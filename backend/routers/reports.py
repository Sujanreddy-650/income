from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from database import DocumentSession, get_db
from models.invoice import Invoice
from models.user import User
from services.report_service import (
    generate_combined_invoices_pdf,
    generate_excel_report,
    generate_individual_invoice_pdf,
)
from services.validation_service import to_decimal
from utils.security import get_current_user

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _filter_by_month(invoices: list[Invoice], month: str) -> list[Invoice]:
    filtered = []
    for inv in invoices:
        ym = (
            inv.invoice_date[:7]
            if inv.invoice_date and len(inv.invoice_date) >= 7
            else inv.created_at.strftime("%Y-%m")
        )
        if ym == month:
            filtered.append(inv)
    return filtered


@router.get("/invoice/{invoice_id}/pdf")
def download_invoice_pdf(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.user_id == current_user.id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found.")

    pdf_bytes = generate_individual_invoice_pdf(invoice)
    filename = f"invoice_{invoice.invoice_number or invoice.id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/combined/pdf")
def download_combined_pdf(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = (
        db.query(Invoice)
        .filter(Invoice.user_id == current_user.id)
        .order_by(Invoice.created_at.desc())
        .all()
    )
    pdf_bytes = generate_combined_invoices_pdf(invoices)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="invoicepilot_combined_invoices.pdf"'
        },
    )


@router.get("/monthly/pdf")
def download_monthly_pdf(
    month: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    target_month = month or datetime.now(timezone.utc).strftime("%Y-%m")
    all_invoices = (
        db.query(Invoice)
        .filter(Invoice.user_id == current_user.id)
        .order_by(Invoice.created_at.desc())
        .all()
    )
    monthly_invoices = _filter_by_month(all_invoices, target_month)
    pdf_bytes = generate_combined_invoices_pdf(
        monthly_invoices,
        title=f"InvoicePilot — Monthly Expense Report ({target_month})",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="monthly_expenses_{target_month}.pdf"'
        },
    )


@router.get("/excel")
def download_excel(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoices = (
        db.query(Invoice)
        .filter(Invoice.user_id == current_user.id)
        .order_by(Invoice.created_at.desc())
        .all()
    )
    xlsx_bytes = generate_excel_report(invoices)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="invoicepilot_expense_report.xlsx"'
        },
    )


@router.get("/monthly/summary")
def get_monthly_summary(
    month: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    target_month = month or datetime.now(timezone.utc).strftime("%Y-%m")
    all_invoices = db.query(Invoice).filter(Invoice.user_id == current_user.id).all()
    monthly_invoices = _filter_by_month(all_invoices, target_month)

    total = sum((to_decimal(i.total_amount) for i in monthly_invoices), Decimal("0.00"))
    paid = sum(
        (to_decimal(i.total_amount) for i in monthly_invoices if i.payment_status == "paid"),
        Decimal("0.00"),
    )
    pending = total - paid

    return {
        "month": target_month,
        "invoice_count": len(monthly_invoices),
        "total_amount": float(total),
        "paid_amount": float(paid),
        "pending_amount": float(pending),
    }
