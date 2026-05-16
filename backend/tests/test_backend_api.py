"""RAB Invoice Maker — backend regression tests."""
import os
import requests
import pytest

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")


# ---- Health ----
def test_root_ok(api_client):
    r = api_client.get(f"{BASE_URL}/api/")
    assert r.status_code == 200
    assert r.json().get("ok") is True


# ---- Auth: PIN ----
class TestPin:
    def test_verify_pin_success(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/verify-pin", json={"pin": "2026"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("success") is True
        assert "pin_token" in body

    def test_verify_pin_wrong(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/verify-pin", json={"pin": "0000"})
        assert r.status_code == 401


# ---- Auth: Login + me + signature ----
class TestAuthLogin:
    def test_login_success(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "RabAdmin@123"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("token_type") == "bearer"
        assert "access_token" in body
        assert "has_signature" in body
        assert isinstance(body["has_signature"], bool)

    def test_login_bad_password(self, api_client):
        r = api_client.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "wrong"})
        assert r.status_code == 401

    def test_me_endpoint(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/auth/me", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["username"] == "admin"
        assert "has_signature" in body

    def test_auth_required_clients(self, api_client):
        r = requests.get(f"{BASE_URL}/api/clients")  # no auth
        assert r.status_code == 401


class TestSignature:
    def test_save_and_get_signature(self, api_client, auth_headers):
        payload = {
            "type": "drawn",
            "paths": ["M10 10 L 100 100", "M20 20 L 60 80"],
            "width": 320,
            "height": 140,
        }
        r = api_client.post(f"{BASE_URL}/api/auth/signature", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        assert r.json().get("success") is True

        g = api_client.get(f"{BASE_URL}/api/auth/signature", headers=auth_headers)
        assert g.status_code == 200
        body = g.json()
        assert body.get("has_signature") is True
        assert body["signature"]["type"] == "drawn"
        assert body["signature"]["paths"] == payload["paths"]

        # me should reflect
        m = api_client.get(f"{BASE_URL}/api/auth/me", headers=auth_headers)
        assert m.json().get("has_signature") is True


# ---- Settings ----
class TestSettings:
    def test_get_settings_seeded(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body.get("company_name") == "R A B Enterprises"
        assert body.get("invoice_prefix") == "RAB"

    def test_update_settings_persists(self, api_client, auth_headers):
        new_gstin = "29ABCDE1234F1Z5"
        r = api_client.put(f"{BASE_URL}/api/settings", json={"gstin": new_gstin}, headers=auth_headers)
        assert r.status_code == 200
        g = api_client.get(f"{BASE_URL}/api/settings", headers=auth_headers)
        assert g.json().get("gstin") == new_gstin


# ---- Services ----
class TestServices:
    def test_list_services_seeded(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/services", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 16, f"Expected 16 seeded services, got {len(items)}"
        names = {s["name"] for s in items}
        assert "Home Deep Cleaning" in names
        assert "Bathroom Deep Cleaning" in names


# ---- Clients CRUD ----
class TestClients:
    created_id = None

    def test_create_client(self, api_client, auth_headers):
        payload = {
            "name": "TEST_Acme Pvt Ltd",
            "phone": "9876543210",
            "whatsapp": "9876543210",
            "email": "acme@test.com",
            "address": "Bangalore",
            "gstin": "29AAAAA0000A1Z5",
        }
        r = api_client.post(f"{BASE_URL}/api/clients", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == payload["name"]
        assert "id" in body
        TestClients.created_id = body["id"]

    def test_list_client(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/clients", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        ids = [c["id"] for c in items]
        assert TestClients.created_id in ids


# ---- Invoices ----
class TestInvoices:
    invoice_id = None
    invoice_id_inter = None

    @pytest.fixture(autouse=True)
    def _setup_client(self, api_client, auth_headers):
        if TestInvoices.invoice_id is None:
            r = api_client.post(f"{BASE_URL}/api/clients", json={"name": "TEST_InvClient", "phone": "9000000000"}, headers=auth_headers)
            assert r.status_code == 200
            TestInvoices._client_id = r.json()["id"]

    def _items(self):
        return [
            {"name": "Home Deep Cleaning", "sac_code": "9987", "unit": "BHK", "quantity": 2, "unit_price": 1000, "gst_percent": 18, "taxable": True},
            {"name": "Bathroom Cleaning", "sac_code": "9987", "unit": "Piece", "quantity": 1, "unit_price": 500, "gst_percent": 18, "taxable": True},
        ]

    def test_create_invoice_intrastate(self, api_client, auth_headers):
        payload = {
            "client_id": TestInvoices._client_id,
            "items": self._items(),
            "is_interstate": False,
            "status": "final",
        }
        r = api_client.post(f"{BASE_URL}/api/invoices", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        # subtotal = 2000+500 = 2500, tax 18% = 450, CGST=225 SGST=225
        assert body["subtotal"] == 2500.0
        assert body["cgst_total"] == 225.0
        assert body["sgst_total"] == 225.0
        assert body["igst_total"] == 0.0
        assert body["grand_total"] == 2950.0
        assert "amount_in_words" in body and body["amount_in_words"]
        assert body["invoice_number"].startswith("RAB-")
        TestInvoices.invoice_id = body["id"]

    def test_create_invoice_interstate(self, api_client, auth_headers):
        payload = {
            "client_id": TestInvoices._client_id,
            "items": self._items(),
            "is_interstate": True,
            "status": "final",
        }
        r = api_client.post(f"{BASE_URL}/api/invoices", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["igst_total"] == 450.0
        assert body["cgst_total"] == 0.0
        assert body["sgst_total"] == 0.0
        TestInvoices.invoice_id_inter = body["id"]

    def test_invoice_html(self, api_client, auth_headers):
        assert TestInvoices.invoice_id is not None
        r = api_client.get(f"{BASE_URL}/api/invoices/{TestInvoices.invoice_id}/html", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        html = body["html"]
        assert "TAX INVOICE" in html
        assert "R A B Enterprises" in html
        assert "Home Deep Cleaning" in html
        assert "Grand Total" in html
        # signature SVG present (was saved earlier)
        assert "<svg" in html

    def test_invoice_duplicate(self, api_client, auth_headers):
        r = api_client.post(f"{BASE_URL}/api/invoices/{TestInvoices.invoice_id}/duplicate", headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "draft"
        assert body["id"] != TestInvoices.invoice_id
        assert len(body["items"]) == 2


# ---- Dashboard / Reports ----
class TestDashboardReports:
    def test_dashboard_stats(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/dashboard/stats", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        for k in ("today", "week", "month", "year", "top_services", "recent_invoices", "daily_revenue"):
            assert k in body, f"missing key {k}"
        assert len(body["daily_revenue"]) == 7

    def test_reports_summary(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/reports/summary?start_date=2020-01-01&end_date=2099-12-31", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        for k in ("totals", "by_status", "top_clients", "top_services"):
            assert k in body

    def test_reports_csv(self, api_client, auth_headers):
        r = api_client.get(f"{BASE_URL}/api/reports/csv", headers=auth_headers)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        text = r.text
        assert "Invoice Number" in text


# ---- Change PIN ----
class TestChangePin:
    def test_change_pin_and_revert(self, api_client, auth_headers):
        r = api_client.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": "2026", "new_pin": "9999"}, headers=auth_headers)
        assert r.status_code == 200, r.text
        # verify new pin works
        v = api_client.post(f"{BASE_URL}/api/auth/verify-pin", json={"pin": "9999"})
        assert v.status_code == 200
        # revert
        r2 = api_client.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": "9999", "new_pin": "2026"}, headers=auth_headers)
        assert r2.status_code == 200

    def test_change_pin_wrong_current(self, api_client, auth_headers):
        r = api_client.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": "wrong", "new_pin": "1234"}, headers=auth_headers)
        assert r.status_code == 401
