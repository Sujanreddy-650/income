import io
from decimal import Decimal
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

from models.invoice import Invoice
from services.validation_service import to_decimal


def _header_table_style():
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 9),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
            ("TOPPADDING", (0, 0), (-1, 0), 8),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("FONTSIZE", (0, 1), (-1, -1), 8.5),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]
    )


def generate_individual_invoice_pdf(invoice: Invoice) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("<b>InvoicePilot — Invoice Detail Report</b>", styles["Title"]))
    elements.append(Spacer(1, 8))
    elements.append(
        Paragraph(
            f"<b>Vendor:</b> {invoice.vendor_name or 'N/A'}<br/>"
            f"<b>Address:</b> {invoice.vendor_address or 'N/A'}<br/>"
            f"<b>Invoice #:</b> {invoice.invoice_number or 'N/A'} &nbsp;&nbsp; "
            f"<b>Date:</b> {invoice.invoice_date or 'N/A'} &nbsp;&nbsp; "
            f"<b>Due Date:</b> {invoice.due_date or 'N/A'}<br/>"
            f"<b>Category:</b> {invoice.category} &nbsp;&nbsp; "
            f"<b>Payment Status:</b> {invoice.payment_status.upper()} &nbsp;&nbsp; "
            f"<b>Validation:</b> {invoice.validation_status.upper()}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 14))

    # Line items table
    rows = [["Product", "Description", "Qty", "Unit Price", "Line Total"]]
    for item in invoice.items:
        rows.append(
            [
                item.product_name or "",
                (item.description or "")[:40],
                str(item.quantity),
                f"{invoice.currency} {to_decimal(item.unit_price)}",
                f"{invoice.currency} {to_decimal(item.line_total)}",
            ]
        )
    if len(rows) == 1:
        rows.append(["No itemized lines recorded", "—", "—", "—", "—"])

    table = Table(rows, colWidths=[125, 165, 50, 85, 85])
    table.setStyle(_header_table_style())
    elements.append(table)
    elements.append(Spacer(1, 14))

    totals_rows = [
        ["Subtotal", f"{invoice.currency} {to_decimal(invoice.subtotal)}"],
        ["Discount", f"{invoice.currency} {to_decimal(invoice.discount)}"],
        ["GST Amount", f"{invoice.currency} {to_decimal(invoice.gst_amount)}"],
        ["Tax Amount", f"{invoice.currency} {to_decimal(invoice.tax_amount)}"],
        ["Total Payable", f"{invoice.currency} {to_decimal(invoice.total_amount)}"],
    ]
    totals_table = Table(totals_rows, colWidths=[140, 120], hAlign="RIGHT")
    totals_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#f1f5f9")),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
            ]
        )
    )
    elements.append(totals_table)

    doc.build(elements)
    return buf.getvalue()


def generate_combined_invoices_pdf(invoices: list[Invoice], title: str = "InvoicePilot — Combined Invoice Ledger") -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=30, leftMargin=30, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = [Paragraph(f"<b>{title}</b>", styles["Title"]), Spacer(1, 10)]

    total_sum = sum((to_decimal(i.total_amount) for i in invoices), Decimal("0.00"))
    paid_sum = sum(
        (to_decimal(i.total_amount) for i in invoices if i.payment_status == "paid"),
        Decimal("0.00"),
    )
    pending_sum = total_sum - paid_sum

    elements.append(
        Paragraph(
            f"<b>Total Invoices:</b> {len(invoices)} &nbsp;&nbsp; "
            f"<b>Total Amount:</b> INR {total_sum} &nbsp;&nbsp; "
            f"<b>Paid:</b> INR {paid_sum} &nbsp;&nbsp; "
            f"<b>Pending/Overdue:</b> INR {pending_sum}",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    rows = [["Invoice #", "Vendor", "Date", "Category", "Validation", "Payment", "Total"]]
    for inv in invoices:
        rows.append(
            [
                (inv.invoice_number or f"#{inv.id}")[:16],
                (inv.vendor_name or inv.original_filename)[:24],
                inv.invoice_date or inv.created_at.strftime("%Y-%m-%d"),
                inv.category,
                inv.validation_status.upper(),
                inv.payment_status.upper(),
                f"{inv.currency} {to_decimal(inv.total_amount)}",
            ]
        )
    if len(rows) == 1:
        rows.append(["—", "No invoices found", "—", "—", "—", "—", "0.00"])

    table = Table(rows, colWidths=[68, 120, 68, 76, 65, 58, 75])
    table.setStyle(_header_table_style())
    elements.append(table)

    doc.build(elements)
    return buf.getvalue()


def generate_excel_report(invoices: list[Invoice]) -> bytes:
    wb = openpyxl.Workbook()

    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

    # Sheet 1: Summary
    ws_sum = wb.active
    ws_sum.title = "Summary"
    total_sum = sum((to_decimal(i.total_amount) for i in invoices), Decimal("0.00"))
    paid_sum = sum(
        (to_decimal(i.total_amount) for i in invoices if i.payment_status == "paid"),
        Decimal("0.00"),
    )
    pending_sum = total_sum - paid_sum

    ws_sum.append(["InvoicePilot Financial Summary", ""])
    ws_sum["A1"].font = Font(size=14, bold=True)
    ws_sum.append(["Total Invoices", len(invoices)])
    ws_sum.append(["Total Spend", float(total_sum)])
    ws_sum.append(["Paid Amount", float(paid_sum)])
    ws_sum.append(["Pending / Overdue Amount", float(pending_sum)])
    ws_sum.column_dimensions["A"].width = 28
    ws_sum.column_dimensions["B"].width = 20

    # Sheet 2: Invoices
    ws_inv = wb.create_sheet("Invoices")
    inv_headers = [
        "ID",
        "Vendor",
        "Invoice Number",
        "Invoice Date",
        "Due Date",
        "Category",
        "Subtotal",
        "Discount",
        "GST Amount",
        "Tax Amount",
        "Total Amount",
        "Currency",
        "Payment Status",
        "Validation Status",
        "Confirmed",
    ]
    ws_inv.append(inv_headers)
    for col_idx in range(1, len(inv_headers) + 1):
        cell = ws_inv.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")

    for inv in invoices:
        ws_inv.append(
            [
                inv.id,
                inv.vendor_name or inv.original_filename,
                inv.invoice_number or "",
                inv.invoice_date or "",
                inv.due_date or "",
                inv.category,
                float(to_decimal(inv.subtotal)),
                float(to_decimal(inv.discount)),
                float(to_decimal(inv.gst_amount)),
                float(to_decimal(inv.tax_amount)),
                float(to_decimal(inv.total_amount)),
                inv.currency,
                inv.payment_status,
                inv.validation_status,
                "Yes" if inv.is_confirmed else "No",
            ]
        )

    for col in ws_inv.columns:
        max_len = max(len(str(c.value or "")) for c in col)
        ws_inv.column_dimensions[col[0].column_letter].width = min(max_len + 4, 32)

    # Sheet 3: Line Items
    ws_items = wb.create_sheet("Line Items")
    item_headers = ["Invoice ID", "Vendor", "Product Name", "Description", "Qty", "Unit Price", "Line Total"]
    ws_items.append(item_headers)
    for col_idx in range(1, len(item_headers) + 1):
        cell = ws_items.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font

    for inv in invoices:
        for item in inv.items:
            ws_items.append(
                [
                    inv.id,
                    inv.vendor_name or inv.original_filename,
                    item.product_name,
                    item.description or "",
                    float(item.quantity or 0),
                    float(to_decimal(item.unit_price)),
                    float(to_decimal(item.line_total)),
                ]
            )

    # Sheet 4: Category Breakdown
    ws_cat = wb.create_sheet("Categories")
    ws_cat.append(["Category", "Invoice Count", "Total Spend"])
    for col_idx in range(1, 4):
        cell = ws_cat.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font

    cat_map: dict[str, dict] = {}
    for inv in invoices:
        cat = inv.category or "Other"
        if cat not in cat_map:
            cat_map[cat] = {"count": 0, "total": Decimal("0.00")}
        cat_map[cat]["count"] += 1
        cat_map[cat]["total"] += to_decimal(inv.total_amount)

    for cat, stats in sorted(cat_map.items(), key=lambda x: x[1]["total"], reverse=True):
        ws_cat.append([cat, stats["count"], float(stats["total"])])

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
