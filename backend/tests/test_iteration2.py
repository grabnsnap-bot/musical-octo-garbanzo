"""Iteration 2 — RAB Invoice Maker backend regression tests.

Focus areas (per E1 review_request):
 - Login still works (no regression)
 - Invoice HTML now uses @page rule and <img class='logo' tag
 - Signature SVG still embedded in invoice HTML
 - POST /api/clients with name 'Walk-in Customer' works (inline ad-hoc customer)
 - PUT /api/settings logo_base64 persists
 - Editable per-line GST % computes correct CGST/SGST per item
"""
import os
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


# ---- Login no regression ----
def test_login_admin_no_regression(api_client):
    r = api_client.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "RabAdmin@123"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]


# ---- Walk-in Customer (inline) ----
class TestWalkInCustomer:
    def test_create_walkin_customer(self, api_client, auth_headers):
        r = api_client.post(
            f"{BASE_URL}/api/clients",
            json={"name": "Walk-in Customer"},
            headers=auth_headers,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == "Walk-in Customer"
        assert body.get("phone", "") == ""
        assert body.get("gstin", "") == ""
        assert "id" in body
        # verify persisted via GET
        g = api_client.get(f"{BASE_URL}/api/clients/{body['id']}", headers=auth_headers)
        assert g.status_code == 200
        assert g.json()["name"] == "Walk-in Customer"


# ---- Settings logo_base64 ----
class TestSettingsLogo:
    SAMPLE_LOGO = (
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgAAIAAAUAAeImBZsAAAAASUVORK5CYII="
    )

    def test_logo_persists(self, api_client, auth_headers):
        r = api_client.put(
            f"{BASE_URL}/api/settings",
            json={"logo_base64": self.SAMPLE_LOGO},
            headers=auth_headers,
        )
        assert r.status_code == 200, r.text
        g = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        assert g.status_code == 200
        assert g.json().get("logo_base64") == self.SAMPLE_LOGO

    def test_logo_can_be_cleared(self, api_client, auth_headers):
        r = api_client.put(
            f"{BASE_URL}/api/settings",
            json={"logo_base64": ""},
            headers=auth_headers,
        )
        assert r.status_code == 200
        g = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        assert g.json().get("logo_base64", "") == ""


# ---- Invoice HTML: @page rule + <img class='logo' + signature SVG ----
class TestInvoiceHtmlPdfFormat:
    _client_id = None
    _invoice_id = None

    def _ensure_client(self, api_client, auth_headers):
        if TestInvoiceHtmlPdfFormat._client_id:
            return TestInvoiceHtmlPdfFormat._client_id
        r = api_client.post(
            f"{BASE_URL}/api/clients",
            json={"name": "TEST_HTMLClient", "phone": "9111111111", "gstin": "29ZZZZZ0000Z1Z5"},
            headers=auth_headers,
        )
        assert r.status_code == 200
        TestInvoiceHtmlPdfFormat._client_id = r.json()["id"]
        return TestInvoiceHtmlPdfFormat._client_id

    def test_ensure_signature_saved(self, api_client, auth_headers):
        # Drawn signature so we can assert SVG path in HTML
        payload = {
            "type": "drawn",
            "paths": ["M10 10 L 80 60", "M20 70 L 120 30"],
            "width": 320,
            "height": 140,
        }
        r = api_client.post(f"{BASE_URL}/api/auth/signature", json=payload, headers=auth_headers)
        assert r.status_code == 200

    def test_create_invoice_then_check_html(self, api_client, auth_headers):
        cid = self._ensure_client(api_client, auth_headers)
        payload = {
            "client_id": cid,
            "items": [
                {"name": "Home Deep Cleaning", "sac_code": "9987", "quantity": 1, "unit_price": 1000, "gst_percent": 18, "taxable": True},
            ],
            "is_interstate": False,
            "status": "final",
        }
        r = api_client.post(f"{BASE_URL}/api/invoices", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        inv = r.json()
        TestInvoiceHtmlPdfFormat._invoice_id = inv["id"]

        h = api_client.get(f"{BASE_URL}/api/invoices/{inv['id']}/html", headers=auth_headers)
        assert h.status_code == 200
        html = h.json()["html"]
        # Compact single-page PDF: @page rule
        assert "@page" in html, "Missing @page rule in invoice HTML"
        # Logo image tag at top
        assert "<img class='logo'" in html or '<img class="logo"' in html, "Missing <img class='logo'> in invoice HTML"
        # Signature SVG (since we drew above)
        assert "<svg" in html, "Missing signature SVG paths in HTML"
        assert "<path d=" in html, "Signature SVG paths missing path 'd' attribute"


# ---- Editable per-line GST % ----
class TestPerLineGst:
    def test_invoice_with_mixed_gst_rates(self, api_client, auth_headers):
        # Create a client
        r = api_client.post(
            f"{BASE_URL}/api/clients",
            json={"name": "TEST_MixedGstClient"},
            headers=auth_headers,
        )
        assert r.status_code == 200
        cid = r.json()["id"]

        # Two items with different GST: 5% on 1000 = 50; 28% on 500 = 140 → totals
        payload = {
            "client_id": cid,
            "items": [
                {"name": "Low Tax", "sac_code": "9987", "quantity": 1, "unit_price": 1000, "gst_percent": 5, "taxable": True},
                {"name": "High Tax", "sac_code": "9987", "quantity": 1, "unit_price": 500, "gst_percent": 28, "taxable": True},
            ],
            "is_interstate": False,
            "status": "final",
            "round_off_enabled": False,
        }
        r = api_client.post(f"{BASE_URL}/api/invoices", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        # Expected: tax_total = 50 + 140 = 190; cgst = 95, sgst = 95
        assert body["subtotal"] == 1500.0
        assert body["tax_total"] == 190.0
        assert body["cgst_total"] == 95.0
        assert body["sgst_total"] == 95.0
        assert body["igst_total"] == 0.0
        assert body["grand_total"] == 1690.0
        # Verify items preserved their gst_percent
        items = body["items"]
        gst_by_name = {it["name"]: it["gst_percent"] for it in items}
        assert gst_by_name["Low Tax"] == 5
        assert gst_by_name["High Tax"] == 28
        # And per-line cgst values
        cgst_by_name = {it["name"]: it["cgst"] for it in items}
        assert cgst_by_name["Low Tax"] == 25.0  # 5% of 1000 / 2
        assert cgst_by_name["High Tax"] == 70.0  # 28% of 500 / 2

    def test_invoice_with_mixed_gst_rates_interstate(self, api_client, auth_headers):
        r = api_client.post(
            f"{BASE_URL}/api/clients",
            json={"name": "TEST_MixedGstInterstate"},
            headers=auth_headers,
        )
        assert r.status_code == 200
        cid = r.json()["id"]
        payload = {
            "client_id": cid,
            "items": [
                {"name": "Low Tax I", "sac_code": "9987", "quantity": 1, "unit_price": 1000, "gst_percent": 5, "taxable": True},
                {"name": "High Tax I", "sac_code": "9987", "quantity": 1, "unit_price": 500, "gst_percent": 28, "taxable": True},
            ],
            "is_interstate": True,
            "status": "final",
            "round_off_enabled": False,
        }
        r = api_client.post(f"{BASE_URL}/api/invoices", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["igst_total"] == 190.0
        assert body["cgst_total"] == 0.0
        assert body["sgst_total"] == 0.0
        items = {it["name"]: it for it in body["items"]}
        assert items["Low Tax I"]["igst"] == 50.0
        assert items["High Tax I"]["igst"] == 140.0
