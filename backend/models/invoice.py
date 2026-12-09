from datetime import datetime, timezone
from decimal import Decimal

from database import DocumentModel, Field


class InvoiceItem(DocumentModel):
    collection = "invoice_items"
    fields = ("id", "invoice_id", "product_name", "description", "quantity", "unit_price", "line_total")
    id = Field()
    invoice_id = Field()
    product_name = Field()
    description = Field()
    quantity = Field(default=Decimal("1.000"))
    unit_price = Field(default=Decimal("0.00"))
    line_total = Field(default=Decimal("0.00"))


class Invoice(DocumentModel):
    collection = "invoices"
    fields = ("id", "user_id", "original_filename", "stored_filename", "file_path", "file_type", "file_size", "status", "raw_ocr_text", "ai_provider_used", "ai_extracted_json", "vendor_name", "vendor_address", "invoice_number", "invoice_date", "due_date", "currency", "subtotal", "discount", "gst_rate", "gst_amount", "tax_amount", "total_amount", "payment_method", "payment_status", "category", "validation_status", "validation_report", "is_confirmed", "notes", "ai_summary", "created_at", "updated_at", "items")
    id = Field()
    user_id = Field()
    original_filename = Field()
    stored_filename = Field()
    file_path = Field()
    file_type = Field()
    file_size = Field(default=0)
    status = Field(default="uploaded")
    raw_ocr_text = Field()
    ai_provider_used = Field()
    ai_extracted_json = Field()
    vendor_name = Field()
    vendor_address = Field()
    invoice_number = Field()
    invoice_date = Field()
    due_date = Field()
    currency = Field(default="INR")
    subtotal = Field(default=Decimal("0.00"))
    discount = Field(default=Decimal("0.00"))
    gst_rate = Field(default=Decimal("0.00"))
    gst_amount = Field(default=Decimal("0.00"))
    tax_amount = Field(default=Decimal("0.00"))
    total_amount = Field(default=Decimal("0.00"))
    payment_method = Field()
    payment_status = Field(default="pending")
    category = Field(default="Other")
    validation_status = Field(default="pending")
    validation_report = Field()
    is_confirmed = Field(default=False)
    notes = Field()
    ai_summary = Field()
    created_at = Field(default=lambda: datetime.now(timezone.utc))
    updated_at = Field(default=lambda: datetime.now(timezone.utc))
    items = Field(default=list)

    def __init__(self, **kwargs):
        raw_items = kwargs.pop("items", [])
        super().__init__(**kwargs)
        self.items = [item if isinstance(item, InvoiceItem) else InvoiceItem(**item) for item in raw_items]
