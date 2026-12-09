import os
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse

from config import get_settings
from database import DocumentSession, get_db, or_
from models.invoice import Invoice, InvoiceItem
from models.user import User
from schemas.invoice import (
    CategoryUpdatePayload,
    InvoiceResponse,
    InvoiceUpdatePayload,
    PaymentStatusPayload,
    UploadBatchResponse,
    UploadHistoryItem,
)
from services.ai_service import AIServiceError, ai_service
from services.categorization_service import categorize_invoice
from services.ocr_service import OCRError, extract_text_from_document
from services.validation_service import to_decimal, validate_invoice_financials
from utils.security import get_current_user

router = APIRouter(prefix="/api/invoices", tags=["Invoices"])

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/octet-stream",  # some clients/tests omit exact mime
}


def _get_user_invoice(invoice_id: int, user: User, db: DocumentSession) -> Invoice:
    invoice = (
        db.query(Invoice)
        .filter(Invoice.id == invoice_id, Invoice.user_id == user.id)
        .first()
    )
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    return invoice


@router.get("/uploads/history", response_model=list[UploadHistoryItem])
def get_upload_history(
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    return (
        db.query(Invoice)
        .filter(Invoice.user_id == current_user.id)
        .order_by(Invoice.created_at.desc())
        .all()
    )


@router.post("/upload", response_model=UploadBatchResponse, status_code=status.HTTP_201_CREATED)
async def upload_invoices(
    files: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided for upload.")

    settings = get_settings()
    user_upload_dir = Path(settings.UPLOAD_DIR) / f"user_{current_user.id}"
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    created_invoices: list[Invoice] = []
    for upload in files:
        orig_name = Path(upload.filename or "document").name
        ext = Path(orig_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type '{ext}' for '{orig_name}'. Allowed: PDF, JPG, JPEG, PNG, WEBP.",
            )
        if upload.content_type and upload.content_type.lower() not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported MIME type '{upload.content_type}' for '{orig_name}'.",
            )

        content = await upload.read()
        if len(content) == 0:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{orig_name}' is empty.")
        if len(content) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"File '{orig_name}' exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
            )

        stored_name = f"{uuid.uuid4().hex}{ext}"
        dest_path = (user_upload_dir / stored_name).resolve()
        dest_path.write_bytes(content)

        invoice = Invoice(
            user_id=current_user.id,
            original_filename=orig_name,
            stored_filename=stored_name,
            file_path=str(dest_path),
            file_type=ext.lstrip("."),
            file_size=len(content),
            status="uploaded",
            validation_status="pending",
            payment_status="pending",
            category="Other",
        )
        db.add(invoice)
        db.commit()
        db.refresh(invoice)
        created_invoices.append(invoice)

    return UploadBatchResponse(
        uploaded_count=len(created_invoices),
        invoices=[InvoiceResponse.model_validate(inv) for inv in created_invoices],
    )


@router.get("", response_model=list[InvoiceResponse])
def list_invoices(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    payment_status: Optional[str] = Query(default=None),
    validation_status: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    query = db.query(Invoice).filter(Invoice.user_id == current_user.id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Invoice.vendor_name.ilike(pattern),
                Invoice.invoice_number.ilike(pattern),
                Invoice.original_filename.ilike(pattern),
                Invoice.category.ilike(pattern),
            )
        )
    if category:
        query = query.filter(Invoice.category == category)
    if payment_status:
        query = query.filter(Invoice.payment_status == payment_status)
    if validation_status:
        query = query.filter(Invoice.validation_status == validation_status)

    return query.order_by(Invoice.created_at.desc()).all()


@router.get("/{invoice_id}", response_model=InvoiceResponse)
def get_invoice(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    return _get_user_invoice(invoice_id, current_user, db)


@router.get("/{invoice_id}/file")
def download_invoice_file(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    if not os.path.exists(invoice.file_path):
        raise HTTPException(status_code=404, detail="Stored invoice file not found on disk.")
    return FileResponse(path=invoice.file_path, filename=invoice.original_filename)


@router.post("/{invoice_id}/extract", response_model=InvoiceResponse)
def extract_invoice(
    invoice_id: int,
    provider: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)

    try:
        ocr_text = extract_text_from_document(invoice.file_path)
    except OCRError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    invoice.raw_ocr_text = ocr_text
    db.commit()

    chosen_provider = provider or current_user.preferred_ai_provider
    try:
        extracted, used_provider = ai_service.extract_invoice_data(
            ocr_text, provider=chosen_provider
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    invoice.ai_provider_used = used_provider
    invoice.ai_extracted_json = extracted
    invoice.vendor_name = extracted.get("vendor_name")
    invoice.vendor_address = extracted.get("vendor_address")
    invoice.invoice_number = extracted.get("invoice_number")
    invoice.invoice_date = extracted.get("invoice_date")
    invoice.due_date = extracted.get("due_date")
    invoice.currency = (extracted.get("currency") or "INR")[:10]
    invoice.subtotal = to_decimal(extracted.get("subtotal"))
    invoice.discount = to_decimal(extracted.get("discount"))
    invoice.gst_rate = to_decimal(extracted.get("gst_rate"))
    invoice.gst_amount = to_decimal(extracted.get("gst_amount"))
    invoice.tax_amount = to_decimal(extracted.get("tax_amount"))
    invoice.total_amount = to_decimal(extracted.get("total_amount"))
    invoice.payment_method = extracted.get("payment_method")

    # Replace items
    invoice.items.clear()
    raw_items = extracted.get("items") or []
    for raw_item in raw_items:
        if not isinstance(raw_item, dict):
            continue
        name = (raw_item.get("product_name") or "Item")[:255]
        qty = Decimal(str(raw_item.get("quantity") or 1))
        unit_price = to_decimal(raw_item.get("unit_price"))
        line_total = to_decimal(raw_item.get("line_total"))
        if line_total == Decimal("0.00") and unit_price > Decimal("0.00"):
            line_total = (qty * unit_price).quantize(Decimal("0.01"))
        invoice.items.append(
            InvoiceItem(
                product_name=name,
                description=raw_item.get("description"),
                quantity=qty,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    invoice.category = categorize_invoice(
        vendor_name=invoice.vendor_name,
        items=raw_items,
        raw_text=ocr_text,
        ai_suggested_category=extracted.get("category"),
    )
    invoice.status = "extracted"
    invoice.is_confirmed = False

    db.flush()
    report = validate_invoice_financials(invoice, db)
    invoice.validation_status = report["status"]
    invoice.validation_report = report

    db.commit()
    db.refresh(invoice)
    return invoice


@router.put("/{invoice_id}", response_model=InvoiceResponse)
def update_invoice(
    invoice_id: int,
    payload: InvoiceUpdatePayload,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)

    if payload.payment_status == "paid" and not payload.is_confirmed and not invoice.is_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Human confirmation is required before approving an invoice as Paid.",
        )

    invoice.vendor_name = payload.vendor_name
    invoice.vendor_address = payload.vendor_address
    invoice.invoice_number = payload.invoice_number
    invoice.invoice_date = payload.invoice_date
    invoice.due_date = payload.due_date
    invoice.currency = (payload.currency or "INR")[:10]
    invoice.subtotal = to_decimal(payload.subtotal)
    invoice.discount = to_decimal(payload.discount)
    invoice.gst_rate = to_decimal(payload.gst_rate)
    invoice.gst_amount = to_decimal(payload.gst_amount)
    invoice.tax_amount = to_decimal(payload.tax_amount)
    invoice.total_amount = to_decimal(payload.total_amount)
    invoice.payment_method = payload.payment_method
    invoice.payment_status = payload.payment_status
    invoice.category = payload.category
    invoice.notes = payload.notes
    invoice.is_confirmed = payload.is_confirmed

    invoice.items.clear()
    for item_in in payload.items:
        invoice.items.append(
            InvoiceItem(
                product_name=item_in.product_name,
                description=item_in.description,
                quantity=item_in.quantity,
                unit_price=to_decimal(item_in.unit_price),
                line_total=to_decimal(item_in.line_total),
            )
        )

    if payload.is_confirmed:
        invoice.status = "confirmed"

    db.flush()
    report = validate_invoice_financials(invoice, db)
    invoice.validation_status = report["status"]
    invoice.validation_report = report

    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/{invoice_id}/validate", response_model=InvoiceResponse)
def validate_invoice_endpoint(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    report = validate_invoice_financials(invoice, db)
    invoice.validation_status = report["status"]
    invoice.validation_report = report
    db.commit()
    db.refresh(invoice)
    return invoice


@router.patch("/{invoice_id}/category", response_model=InvoiceResponse)
def update_invoice_category(
    invoice_id: int,
    payload: CategoryUpdatePayload,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    invoice.category = payload.category
    db.commit()
    db.refresh(invoice)
    return invoice


@router.patch("/{invoice_id}/payment-status", response_model=InvoiceResponse)
def update_payment_status(
    invoice_id: int,
    payload: PaymentStatusPayload,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    if payload.payment_status == "paid" and not invoice.is_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Human review confirmation is required before marking an invoice as Paid.",
        )
    invoice.payment_status = payload.payment_status
    db.commit()
    db.refresh(invoice)
    return invoice


@router.post("/{invoice_id}/summary", response_model=InvoiceResponse)
def generate_summary(
    invoice_id: int,
    provider: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    report = validate_invoice_financials(invoice, db)
    invoice.validation_status = report["status"]
    invoice.validation_report = report

    snapshot = {
        "vendor_name": invoice.vendor_name,
        "vendor_address": invoice.vendor_address,
        "invoice_number": invoice.invoice_number,
        "invoice_date": invoice.invoice_date,
        "due_date": invoice.due_date,
        "currency": invoice.currency,
        "subtotal": float(to_decimal(invoice.subtotal)),
        "discount": float(to_decimal(invoice.discount)),
        "gst_amount": float(to_decimal(invoice.gst_amount)),
        "tax_amount": float(to_decimal(invoice.tax_amount)),
        "total_amount": float(to_decimal(invoice.total_amount)),
        "expense_category": invoice.category,
        "payment_status": invoice.payment_status,
        "items": [
            {
                "product_name": it.product_name,
                "quantity": float(it.quantity),
                "unit_price": float(to_decimal(it.unit_price)),
                "line_total": float(to_decimal(it.line_total)),
            }
            for it in invoice.items
        ],
        "validation_report": report,
    }

    chosen_provider = provider or current_user.preferred_ai_provider
    try:
        summary, _ = ai_service.generate_invoice_summary(snapshot, provider=chosen_provider)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    invoice.ai_summary = summary
    db.commit()
    db.refresh(invoice)
    return invoice


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: DocumentSession = Depends(get_db),
):
    invoice = _get_user_invoice(invoice_id, current_user, db)
    file_path = invoice.file_path
    db.delete(invoice)
    db.commit()
    if file_path and os.path.exists(file_path):
        try:
            os.remove(file_path)
        except OSError:
            pass
    return None
