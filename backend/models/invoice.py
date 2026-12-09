from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    Numeric,
    Boolean,
    ForeignKey,
    JSON,
)
from sqlalchemy.orm import relationship

from database import Base


class Invoice(Base):
    __tablename__ = "invoices"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # Uploaded file metadata
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)

    # Processing state
    status = Column(String(32), default="uploaded", nullable=False)
    raw_ocr_text = Column(Text, nullable=True)
    ai_provider_used = Column(String(32), nullable=True)
    ai_extracted_json = Column(JSON, nullable=True)

    # Extracted & user-reviewed invoice metadata
    vendor_name = Column(String(255), nullable=True, index=True)
    vendor_address = Column(Text, nullable=True)
    invoice_number = Column(String(128), nullable=True, index=True)
    invoice_date = Column(String(32), nullable=True, index=True)
    due_date = Column(String(32), nullable=True)
    currency = Column(String(10), default="INR", nullable=False)

    # Financial fields (Decimal / Numeric precision)
    subtotal = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    discount = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    gst_rate = Column(Numeric(6, 2), default=Decimal("0.00"), nullable=False)
    gst_amount = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    tax_amount = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    total_amount = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)

    payment_method = Column(String(64), nullable=True)
    payment_status = Column(String(32), default="pending", nullable=False, index=True)
    category = Column(String(64), default="Other", nullable=False, index=True)

    # Validation & confirmation
    validation_status = Column(String(32), default="pending", nullable=False, index=True)
    validation_report = Column(JSON, nullable=True)
    is_confirmed = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)

    # AI Summary
    ai_summary = Column(JSON, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    owner = relationship("User", back_populates="invoices")
    items = relationship(
        "InvoiceItem",
        back_populates="invoice",
        cascade="all, delete-orphan",
        order_by="InvoiceItem.id",
    )


class InvoiceItem(Base):
    __tablename__ = "invoice_items"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(
        Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    quantity = Column(Numeric(12, 3), default=Decimal("1.000"), nullable=False)
    unit_price = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    line_total = Column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)

    invoice = relationship("Invoice", back_populates="items")
