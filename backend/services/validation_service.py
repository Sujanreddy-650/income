from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Optional
from sqlalchemy.orm import Session

from models.invoice import Invoice

TOLERANCE = Decimal("0.05")
TWO_PLACES = Decimal("0.01")


def to_decimal(value, default: str = "0.00") -> Decimal:
    if value is None or value == "":
        return Decimal(default)
    if isinstance(value, Decimal):
        return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    try:
        cleaned = str(value).replace(",", "").replace("₹", "").replace("$", "").strip()
        return Decimal(cleaned).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return Decimal(default)


def validate_invoice_financials(invoice: Invoice, db: Optional[Session] = None) -> dict:
    """
    Deterministic financial validation using Python Decimal.
    AI must never perform final financial calculations.
    """
    checks: list[dict] = []

    def add_check(check_name: str, severity: str, message: str):
        checks.append(
            {
                "check": check_name,
                "severity": severity,
                "message": message,
            }
        )

    # 1. Missing required fields
    missing_fields = []
    if not (invoice.vendor_name and invoice.vendor_name.strip()):
        missing_fields.append("vendor_name")
    if not (invoice.invoice_number and invoice.invoice_number.strip()):
        missing_fields.append("invoice_number")
    if not (invoice.invoice_date and invoice.invoice_date.strip()):
        missing_fields.append("invoice_date")
    if to_decimal(invoice.total_amount) <= Decimal("0.00"):
        missing_fields.append("total_amount")

    if missing_fields:
        add_check(
            "Missing Fields",
            "warning",
            f"Missing or zero fields detected: {', '.join(missing_fields)}.",
        )
    else:
        add_check("Missing Fields", "valid", "All key invoice metadata fields are present.")

    # 2. Duplicate invoice number check (per user)
    if db is not None and invoice.invoice_number and invoice.invoice_number.strip():
        dup_query = db.query(Invoice).filter(
            Invoice.user_id == invoice.user_id,
            Invoice.invoice_number == invoice.invoice_number.strip(),
            Invoice.id != invoice.id,
        )
        duplicates = dup_query.all()
        if duplicates:
            add_check(
                "Duplicate Invoice Number",
                "error",
                f"Duplicate invoice number '{invoice.invoice_number}' matches invoice ID(s): "
                + ", ".join(str(d.id) for d in duplicates),
            )
        else:
            add_check(
                "Duplicate Invoice Number",
                "valid",
                f"Invoice number '{invoice.invoice_number}' is unique for your account.",
            )

    # 3. Line item calculations: quantity * unit_price == line_total
    items = invoice.items or []
    line_sum = Decimal("0.00")
    line_errors = 0
    for idx, item in enumerate(items, start=1):
        qty = Decimal(str(item.quantity or 0))
        unit_price = to_decimal(item.unit_price)
        expected_line = (qty * unit_price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        recorded_line = to_decimal(item.line_total)
        if recorded_line == Decimal("0.00") and expected_line > Decimal("0.00"):
            recorded_line = expected_line
        line_sum += recorded_line
        if (expected_line - recorded_line).copy_abs() > TOLERANCE:
            line_errors += 1
            add_check(
                f"Line Item #{idx}",
                "error",
                f"'{item.product_name}': qty ({qty}) × unit price ({unit_price}) = {expected_line}, "
                f"but recorded line total is {recorded_line}.",
            )

    if items and line_errors == 0:
        add_check(
            "Line Item Math",
            "valid",
            f"All {len(items)} line item(s) match quantity × unit price.",
        )

    subtotal = to_decimal(invoice.subtotal)
    discount = to_decimal(invoice.discount)
    gst_rate = to_decimal(invoice.gst_rate)
    gst_amount = to_decimal(invoice.gst_amount)
    tax_amount = to_decimal(invoice.tax_amount)
    total_amount = to_decimal(invoice.total_amount)

    # 4. Subtotal vs sum of line items
    if items:
        if subtotal == Decimal("0.00"):
            add_check(
                "Subtotal Check",
                "warning",
                f"Subtotal is 0.00 while line items sum to {line_sum}.",
            )
        elif (subtotal - line_sum).copy_abs() > TOLERANCE:
            add_check(
                "Subtotal Check",
                "error",
                f"Subtotal ({subtotal}) does not match sum of line items ({line_sum}).",
            )
        else:
            add_check(
                "Subtotal Check",
                "valid",
                f"Subtotal ({subtotal}) matches sum of line items ({line_sum}).",
            )

    # 5. Discount sanity check
    if discount < Decimal("0.00"):
        add_check("Discount Check", "error", f"Discount ({discount}) cannot be negative.")
    elif subtotal > Decimal("0.00") and discount > subtotal:
        add_check(
            "Discount Check",
            "error",
            f"Discount ({discount}) exceeds subtotal ({subtotal}).",
        )
    else:
        add_check("Discount Check", "valid", f"Discount ({discount}) is valid.")

    # 6. GST calculation check
    taxable_base = (subtotal - discount) if subtotal > Decimal("0.00") else Decimal("0.00")
    if gst_rate > Decimal("0.00") and taxable_base > Decimal("0.00"):
        expected_gst = (taxable_base * gst_rate / Decimal("100")).quantize(
            TWO_PLACES, rounding=ROUND_HALF_UP
        )
        effective_gst = gst_amount if gst_amount > Decimal("0.00") else tax_amount
        if (expected_gst - effective_gst).copy_abs() > TOLERANCE:
            add_check(
                "GST Calculation",
                "warning",
                f"Expected GST at {gst_rate}% on {taxable_base} is {expected_gst}, "
                f"but recorded GST/tax is {effective_gst}.",
            )
        else:
            add_check(
                "GST Calculation",
                "valid",
                f"GST ({effective_gst}) matches {gst_rate}% of taxable base ({taxable_base}).",
            )

    # 7. Total amount formula: (subtotal - discount) + effective_tax == total_amount
    effective_tax = tax_amount if tax_amount > Decimal("0.00") else gst_amount
    if gst_amount > Decimal("0.00") and tax_amount > Decimal("0.00") and gst_amount != tax_amount:
        # If both fields are distinct, check both possibilities (tax_amount includes gst or is additional)
        expected_total_inclusive = (taxable_base + tax_amount).quantize(
            TWO_PLACES, rounding=ROUND_HALF_UP
        )
        expected_total_combined = (taxable_base + gst_amount + tax_amount).quantize(
            TWO_PLACES, rounding=ROUND_HALF_UP
        )
        if (total_amount - expected_total_inclusive).copy_abs() <= TOLERANCE:
            expected_total = expected_total_inclusive
        else:
            expected_total = expected_total_combined
    else:
        expected_total = (taxable_base + effective_tax).quantize(
            TWO_PLACES, rounding=ROUND_HALF_UP
        )

    if subtotal > Decimal("0.00"):
        if (total_amount - expected_total).copy_abs() > TOLERANCE:
            add_check(
                "Total Amount Check",
                "error",
                f"Recorded total ({total_amount}) differs from expected total ({expected_total}) "
                f"[Subtotal {subtotal} - Discount {discount} + Tax {effective_tax}].",
            )
        else:
            add_check(
                "Total Amount Check",
                "valid",
                f"Total amount ({total_amount}) reconciles accurately.",
            )

    # Determine overall status
    severities = {c["severity"] for c in checks}
    if "error" in severities:
        overall = "error"
    elif "warning" in severities:
        overall = "warning"
    else:
        overall = "valid"

    return {
        "status": overall,
        "computed": {
            "line_items_sum": str(line_sum),
            "taxable_base": str(taxable_base),
            "expected_total": str(expected_total),
            "recorded_total": str(total_amount),
        },
        "checks": checks,
    }
