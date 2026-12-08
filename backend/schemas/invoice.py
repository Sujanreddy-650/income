from datetime import datetime
from decimal import Decimal
from typing import Any, Optional
from pydantic import BaseModel, Field, field_validator


VALID_CATEGORIES = [
    "Food",
    "Shopping",
    "Travel",
    "Medical",
    "Office expenses",
    "Utilities",
    "Education",
    "Other",
]

VALID_PAYMENT_STATUSES = ["pending", "paid", "overdue"]


class InvoiceItemPayload(BaseModel):
    product_name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    quantity: Decimal = Field(default=Decimal("1"))
    unit_price: Decimal = Field(default=Decimal("0.00"))
    line_total: Decimal = Field(default=Decimal("0.00"))


class InvoiceItemResponse(BaseModel):
    id: int
    product_name: str
    description: Optional[str] = None
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class InvoiceUpdatePayload(BaseModel):
    vendor_name: Optional[str] = None
    vendor_address: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    currency: str = "INR"
    subtotal: Decimal = Decimal("0.00")
    discount: Decimal = Decimal("0.00")
    gst_rate: Decimal = Decimal("0.00")
    gst_amount: Decimal = Decimal("0.00")
    tax_amount: Decimal = Decimal("0.00")
    total_amount: Decimal = Decimal("0.00")
    payment_method: Optional[str] = None
    payment_status: str = "pending"
    category: str = "Other"
    notes: Optional[str] = None
    is_confirmed: bool = False
    items: list[InvoiceItemPayload] = []

    @field_validator("category")
    @classmethod
    def check_category(cls, v: str) -> str:
        if v not in VALID_CATEGORIES:
            return "Other"
        return v

    @field_validator("payment_status")
    @classmethod
    def check_payment_status(cls, v: str) -> str:
        if v not in VALID_PAYMENT_STATUSES:
            raise ValueError(f"payment_status must be one of {VALID_PAYMENT_STATUSES}")
        return v


class CategoryUpdatePayload(BaseModel):
    category: str

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in VALID_CATEGORIES:
            raise ValueError(f"Invalid category. Choose from {VALID_CATEGORIES}")
        return v


class PaymentStatusPayload(BaseModel):
    payment_status: str

    @field_validator("payment_status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in VALID_PAYMENT_STATUSES:
            raise ValueError(f"Invalid payment status. Choose from {VALID_PAYMENT_STATUSES}")
        return v


class InvoiceResponse(BaseModel):
    id: int
    user_id: int
    original_filename: str
    file_type: str
    file_size: int
    status: str
    raw_ocr_text: Optional[str] = None
    ai_provider_used: Optional[str] = None
    vendor_name: Optional[str] = None
    vendor_address: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    currency: str
    subtotal: Decimal
    discount: Decimal
    gst_rate: Decimal
    gst_amount: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    payment_method: Optional[str] = None
    payment_status: str
    category: str
    validation_status: str
    validation_report: Optional[dict[str, Any]] = None
    is_confirmed: bool
    notes: Optional[str] = None
    ai_summary: Optional[dict[str, Any]] = None
    items: list[InvoiceItemResponse] = []
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UploadHistoryItem(BaseModel):
    id: int
    original_filename: str
    file_type: str
    file_size: int
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class UploadBatchResponse(BaseModel):
    uploaded_count: int
    invoices: list[InvoiceResponse]
