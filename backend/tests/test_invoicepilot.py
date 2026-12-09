import io
from decimal import Decimal
from unittest.mock import patch

import openpyxl
import pytest
from PIL import Image
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from config import get_settings
from services.ai_service import AIServiceError, ai_service


def _create_sample_invoice_pdf_bytes(text_lines: list[str]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    y = 750
    for line in text_lines:
        c.drawString(50, y, line)
        y -= 20
    c.save()
    return buf.getvalue()


def _create_sample_png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (200, 80), color=(255, 255, 255))
    img.save(buf, format="PNG")
    return buf.getvalue()


def _register_and_login(client, email="alice@example.com", name="Alice Tester"):
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": name,
            "company_name": "Acme Corp",
            "password": "Password123!",
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(test_env):
    client, _, _ = test_env
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
    assert res.json()["app"] == "InvoicePilot"


@pytest.mark.parametrize(
    "origin",
    [
        "https://incomeai.vercel.app",
        "https://incomeai-git-fix-register-team.vercel.app",
    ],
)
def test_cors_allows_production_and_preview_vercel_origins(test_env, origin):
    client, _, _ = test_env
    response = client.options(
        "/api/auth/register",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


def test_auth_lifecycle_and_profile(test_env):
    client, _, _ = test_env

    # Unauthenticated access rejected
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/invoices").status_code == 401

    # Register
    headers = _register_and_login(client, "user1@example.com", "User One")

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "user1@example.com",
            "full_name": "Dup",
            "password": "Password123!",
        },
    )
    assert dup.status_code == 409

    # Invalid login rejected
    bad = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "wrong"},
    )
    assert bad.status_code == 401

    # Valid login succeeds
    good = client.post(
        "/api/auth/login",
        json={"email": "user1@example.com", "password": "Password123!"},
    )
    assert good.status_code == 200
    assert "access_token" in good.json()

    # Profile get & update
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "user1@example.com"

    upd = client.put(
        "/api/auth/me",
        headers=headers,
        json={"full_name": "User One Updated", "company_name": "Pilot Labs"},
    )
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "User One Updated"
    assert upd.json()["company_name"] == "Pilot Labs"

    # Logout endpoint
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200


def test_upload_validation_isolation_and_history(test_env):
    client, _, _ = test_env
    headers_a = _register_and_login(client, "a@example.com", "Alice")
    headers_b = _register_and_login(client, "b@example.com", "Bob")

    # Reject unsupported file extension
    bad_ext = client.post(
        "/api/invoices/upload",
        headers=headers_a,
        files={"files": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # Reject empty file
    empty_file = client.post(
        "/api/invoices/upload",
        headers=headers_a,
        files={"files": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_file.status_code == 400

    # Batch upload PDF + PNG
    pdf_bytes = _create_sample_invoice_pdf_bytes(["Sample Invoice #1001"])
    png_bytes = _create_sample_png_bytes()
    upload = client.post(
        "/api/invoices/upload",
        headers=headers_a,
        files=[
            ("files", ("inv1.pdf", pdf_bytes, "application/pdf")),
            ("files", ("receipt.png", png_bytes, "image/png")),
        ],
    )
    assert upload.status_code == 201, upload.text
    assert upload.json()["uploaded_count"] == 2
    inv_id = upload.json()["invoices"][0]["id"]

    # History endpoint
    hist = client.get("/api/invoices/uploads/history", headers=headers_a)
    assert hist.status_code == 200
    assert len(hist.json()) == 2

    # User B cannot access User A's invoice
    assert client.get(f"/api/invoices/{inv_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/invoices/{inv_id}", headers=headers_b).status_code == 404

    # Download original file works for owner
    dl = client.get(f"/api/invoices/{inv_id}/file", headers=headers_a)
    assert dl.status_code == 200
    assert len(dl.content) > 0


def test_ocr_ai_extraction_gemini_and_groq_and_missing_key(test_env):
    client, _, _ = test_env
    headers = _register_and_login(client, "extract@example.com", "Extractor")

    pdf_bytes = _create_sample_invoice_pdf_bytes(
        [
            "Vendor: CloudTech Office Supplies",
            "Invoice Number: INV-2026-009",
            "Date: 2026-12-05",
            "Item: Wireless Mouse x 2 @ 500.00 = 1000.00",
            "Subtotal: 1000.00",
            "GST 18%: 180.00",
            "Total: 1180.00",
        ]
    )
    up = client.post(
        "/api/invoices/upload",
        headers=headers,
        files={"files": ("cloudtech.pdf", pdf_bytes, "application/pdf")},
    )
    inv_id = up.json()["invoices"][0]["id"]

    # 1. Missing API key returns clean error (not 500)
    settings = get_settings()
    settings.GEMINI_API_KEY = ""
    settings.GROQ_API_KEY = ""
    missing_res = client.post(
        f"/api/invoices/{inv_id}/extract?provider=gemini", headers=headers
    )
    assert missing_res.status_code == 400
    assert "GEMINI_API_KEY" in missing_res.json()["detail"]

    # 2. Provider switching endpoint
    sw = client.put("/api/ai/provider", headers=headers, json={"provider": "groq"})
    assert sw.status_code == 200
    assert sw.json()["active_provider"] == "groq"

    # 3. Mocked Gemini & Groq structured extraction using real PyMuPDF OCR text
    mock_extracted = {
        "vendor_name": "CloudTech Office Supplies",
        "vendor_address": "123 Tech Park, Bengaluru",
        "invoice_number": "INV-2026-009",
        "invoice_date": "2026-12-05",
        "due_date": "2026-12-20",
        "currency": "INR",
        "items": [
            {
                "product_name": "Wireless Mouse",
                "description": "Ergonomic USB Mouse",
                "quantity": 2,
                "unit_price": 500.00,
                "line_total": 1000.00,
            }
        ],
        "subtotal": 1000.00,
        "discount": 0.00,
        "gst_rate": 18.00,
        "gst_amount": 180.00,
        "tax_amount": 180.00,
        "total_amount": 1180.00,
        "payment_method": "UPI",
        "category": "Office expenses",
    }

    with patch.object(
        ai_service,
        "_call_gemini",
        return_value=__import__("json").dumps(mock_extracted),
    ):
        settings.GEMINI_API_KEY = "test-gemini-key"
        ext_gemini = client.post(
            f"/api/invoices/{inv_id}/extract?provider=gemini", headers=headers
        )
        assert ext_gemini.status_code == 200, ext_gemini.text
        data = ext_gemini.json()
        assert "CloudTech Office Supplies" in data["raw_ocr_text"]
        assert data["ai_provider_used"] == "gemini"
        assert data["validation_status"] == "valid"
        assert Decimal(data["total_amount"]) == Decimal("1180.00")

    with patch.object(
        ai_service,
        "_call_groq",
        return_value=__import__("json").dumps(mock_extracted),
    ):
        settings.GROQ_API_KEY = "test-groq-key"
        ext_groq = client.post(
            f"/api/invoices/{inv_id}/extract?provider=groq", headers=headers
        )
        assert ext_groq.status_code == 200, ext_groq.text
        assert ext_groq.json()["ai_provider_used"] == "groq"

    # 4. Timeout handling
    with patch.object(
        ai_service,
        "extract_invoice_data",
        side_effect=AIServiceError("AI provider 'gemini' timed out", status_code=504),
    ):
        timeout_res = client.post(f"/api/invoices/{inv_id}/extract", headers=headers)
        assert timeout_res.status_code == 504


def test_financial_validation_review_categorization_analytics_summary_and_reports(test_env):
    client, _, _ = test_env
    headers = _register_and_login(client, "fin@example.com", "Finance Ops")

    pdf1 = _create_sample_invoice_pdf_bytes(["Swiggy Food Order #SW-101"])
    pdf2 = _create_sample_invoice_pdf_bytes(["AWS Cloud Hosting #AWS-202"])
    up = client.post(
        "/api/invoices/upload",
        headers=headers,
        files=[
            ("files", ("food.pdf", pdf1, "application/pdf")),
            ("files", ("aws.pdf", pdf2, "application/pdf")),
        ],
    )
    inv1_id = up.json()["invoices"][0]["id"]
    inv2_id = up.json()["invoices"][1]["id"]

    # Cannot mark Paid before human review confirmation
    premature = client.patch(
        f"/api/invoices/{inv1_id}/payment-status",
        headers=headers,
        json={"payment_status": "paid"},
    )
    assert premature.status_code == 400

    # Save invalid math first -> validation_status == 'error'
    bad_math = client.put(
        f"/api/invoices/{inv1_id}",
        headers=headers,
        json={
            "vendor_name": "Swiggy Restaurant",
            "invoice_number": "SW-101",
            "invoice_date": "2026-12-06",
            "currency": "INR",
            "subtotal": "500.00",
            "discount": "0.00",
            "gst_rate": "5.00",
            "gst_amount": "25.00",
            "tax_amount": "25.00",
            "total_amount": "999.00",  # wrong total
            "category": "Food",
            "payment_status": "pending",
            "is_confirmed": False,
            "items": [
                {
                    "product_name": "Lunch Meal",
                    "quantity": "2",
                    "unit_price": "250.00",
                    "line_total": "500.00",
                }
            ],
        },
    )
    assert bad_math.status_code == 200
    assert bad_math.json()["validation_status"] == "error"

    # Fix math and confirm -> validation_status == 'valid'
    fixed = client.put(
        f"/api/invoices/{inv1_id}",
        headers=headers,
        json={
            "vendor_name": "Swiggy Restaurant",
            "invoice_number": "SW-101",
            "invoice_date": "2026-12-06",
            "currency": "INR",
            "subtotal": "500.00",
            "discount": "0.00",
            "gst_rate": "5.00",
            "gst_amount": "25.00",
            "tax_amount": "25.00",
            "total_amount": "525.00",
            "category": "Food",
            "payment_status": "pending",
            "is_confirmed": True,
            "items": [
                {
                    "product_name": "Lunch Meal",
                    "quantity": "2",
                    "unit_price": "250.00",
                    "line_total": "500.00",
                }
            ],
        },
    )
    assert fixed.status_code == 200
    assert fixed.json()["validation_status"] == "valid"
    assert fixed.json()["is_confirmed"] is True

    # Approve payment after confirmation
    paid = client.patch(
        f"/api/invoices/{inv1_id}/payment-status",
        headers=headers,
        json={"payment_status": "paid"},
    )
    assert paid.status_code == 200
    assert paid.json()["payment_status"] == "paid"

    # Duplicate invoice number detection on inv2
    dup_inv2 = client.put(
        f"/api/invoices/{inv2_id}",
        headers=headers,
        json={
            "vendor_name": "AWS",
            "invoice_number": "SW-101",  # duplicate!
            "invoice_date": "2026-12-06",
            "currency": "INR",
            "subtotal": "1000.00",
            "discount": "0.00",
            "gst_rate": "18.00",
            "gst_amount": "180.00",
            "tax_amount": "180.00",
            "total_amount": "1180.00",
            "category": "Office expenses",
            "payment_status": "pending",
            "is_confirmed": True,
            "items": [],
        },
    )
    assert dup_inv2.status_code == 200
    assert dup_inv2.json()["validation_status"] == "error"
    checks = [c["check"] for c in dup_inv2.json()["validation_report"]["checks"] if c["severity"] == "error"]
    assert "Duplicate Invoice Number" in checks

    # Manual category update
    cat_upd = client.patch(
        f"/api/invoices/{inv2_id}/category",
        headers=headers,
        json={"category": "Utilities"},
    )
    assert cat_upd.status_code == 200
    assert cat_upd.json()["category"] == "Utilities"

    # Analytics dashboard & overview reflect actual DB values (525.00 + 1180.00 = 1705.00)
    dash = client.get("/api/analytics/dashboard", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["total_invoices"] == 2
    assert dash.json()["total_expenses"] == 1705.0
    assert dash.json()["paid_amount"] == 525.0
    assert dash.json()["pending_amount"] == 1180.0

    overview = client.get("/api/analytics/overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["highest_category"]["category"] == "Utilities"

    # AI Invoice Summary
    mock_summary = {
        "vendor_overview": "Swiggy Restaurant corporate meal order.",
        "invoice_number": "SW-101",
        "invoice_dates": "2026-12-06",
        "product_or_service_summary": "2x Lunch Meal",
        "subtotal": 500.00,
        "gst": 25.00,
        "total_payable": 525.00,
        "expense_category": "Food",
        "financial_validation_observations": ["All math checks passed."],
        "missing_information": [],
        "potential_discrepancies": [],
        "recommended_next_action": "Archive paid receipt.",
    }
    settings = get_settings()
    settings.GEMINI_API_KEY = "test-key"
    with patch.object(
        ai_service,
        "_call_gemini",
        return_value=__import__("json").dumps(mock_summary),
    ):
        sum_res = client.post(f"/api/invoices/{inv1_id}/summary?provider=gemini", headers=headers)
        assert sum_res.status_code == 200
        assert sum_res.json()["ai_summary"]["invoice_number"] == "SW-101"

    # Reports: Individual PDF, Combined PDF, Monthly PDF, Monthly Summary, Excel
    single_pdf = client.get(f"/api/reports/invoice/{inv1_id}/pdf", headers=headers)
    assert single_pdf.status_code == 200
    assert single_pdf.content.startswith(b"%PDF")

    comb_pdf = client.get("/api/reports/combined/pdf", headers=headers)
    assert comb_pdf.status_code == 200
    assert comb_pdf.content.startswith(b"%PDF")

    mon_pdf = client.get("/api/reports/monthly/pdf?month=2026-12", headers=headers)
    assert mon_pdf.status_code == 200
    assert mon_pdf.content.startswith(b"%PDF")

    mon_sum = client.get("/api/reports/monthly/summary?month=2026-12", headers=headers)
    assert mon_sum.status_code == 200
    assert mon_sum.json()["total_amount"] == 1705.0

    excel_res = client.get("/api/reports/excel", headers=headers)
    assert excel_res.status_code == 200
    wb = openpyxl.load_workbook(io.BytesIO(excel_res.content))
    assert "Summary" in wb.sheetnames
    assert "Invoices" in wb.sheetnames
    assert wb["Summary"]["B3"].value == 1705.0


def test_categorization_and_decimal_edge_cases(test_env):
    from models.invoice import Invoice, InvoiceItem
    from services.categorization_service import categorize_invoice
    from services.ocr_service import OCRError, extract_text_from_document
    from services.validation_service import validate_invoice_financials

    # Keyword categorization
    assert categorize_invoice(vendor_name="Apollo Pharmacy", raw_text="Medicine bill") == "Medical"
    assert categorize_invoice(vendor_name="IndiGo Airlines", raw_text="Flight ticket") == "Travel"
    assert categorize_invoice(vendor_name="Airtel Broadband", raw_text="Fiber internet bill") == "Utilities"

    # Line item mismatch + discount exceeding subtotal + GST mismatch warning
    inv = Invoice(
        id=99,
        user_id=1,
        original_filename="edge.pdf",
        stored_filename="edge.pdf",
        file_path="/tmp/edge.pdf",
        file_type="pdf",
        file_size=100,
        vendor_name="Test Vendor",
        invoice_number="INV-EDGE-1",
        invoice_date="2026-12-07",
        subtotal=Decimal("100.00"),
        discount=Decimal("150.00"),
        gst_rate=Decimal("18.00"),
        gst_amount=Decimal("5.00"),
        tax_amount=Decimal("5.00"),
        total_amount=Decimal("105.00"),
        items=[
            InvoiceItem(
                product_name="Item A",
                quantity=Decimal("3"),
                unit_price=Decimal("40.00"),
                line_total=Decimal("100.00"),  # should be 120.00
            )
        ],
    )
    report = validate_invoice_financials(inv)
    assert report["status"] == "error"
    check_names = {c["check"]: c["severity"] for c in report["checks"]}
    assert check_names["Line Item #1"] == "error"
    assert check_names["Discount Check"] == "error"

    # Missing file raises OCRError cleanly
    try:
        extract_text_from_document("/tmp/nonexistent_invoice_file.pdf")
        assert False, "Expected OCRError"
    except OCRError as exc:
        assert "not found" in str(exc)

