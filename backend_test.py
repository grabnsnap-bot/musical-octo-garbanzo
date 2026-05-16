"""
Backend tests for RAB Invoice Maker.
Hits the public ingress URL with /api prefix using requests.
"""
import os
import re
import sys
from pathlib import Path

import requests

# Resolve backend URL from frontend/.env
ENV_PATH = Path("/app/frontend/.env")
BACKEND_URL = None
for line in ENV_PATH.read_text().splitlines():
    if line.startswith("EXPO_PUBLIC_BACKEND_URL"):
        BACKEND_URL = line.split("=", 1)[1].strip().strip('"').strip("'")
        break
assert BACKEND_URL, "EXPO_PUBLIC_BACKEND_URL missing in /app/frontend/.env"
BASE = BACKEND_URL.rstrip("/") + "/api"
print(f"BASE = {BASE}")

PIN = "2026"
ADMIN_USER = "admin"
ADMIN_PASS = "RabAdmin@123"

results = []
def record(name, ok, detail=""):
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name}: {detail}")
    results.append((name, ok, detail))


# ---------------------------------------------------------------------------
# 1. PIN verify
# ---------------------------------------------------------------------------
r = requests.post(f"{BASE}/auth/verify-pin", json={"pin": PIN}, timeout=30)
ok = r.status_code == 200 and r.json().get("success") is True
record("PIN verify", ok, f"status={r.status_code} body={r.text[:200]}")

# ---------------------------------------------------------------------------
# 2. Login
# ---------------------------------------------------------------------------
r = requests.post(f"{BASE}/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASS}, timeout=30)
ok = r.status_code == 200 and "access_token" in r.json()
token = r.json().get("access_token") if ok else None
record("Login", ok, f"status={r.status_code} has_token={bool(token)}")
if not token:
    sys.exit(1)
H = {"Authorization": f"Bearer {token}"}

# ---------------------------------------------------------------------------
# 3. Settings: whatsapp_template contains "thank you" (case-insensitive)
# ---------------------------------------------------------------------------
r = requests.get(f"{BASE}/settings", headers=H, timeout=30)
settings = r.json() if r.status_code == 200 else {}
wt = settings.get("whatsapp_template", "")
ok = r.status_code == 200 and "thank you" in wt.lower()
record("Settings whatsapp_template", ok, f"status={r.status_code} contains_thank_you={'thank you' in wt.lower()}")

# ---------------------------------------------------------------------------
# 4. Create client
# ---------------------------------------------------------------------------
client_payload = {
    "name": "Aarav Sharma",
    "phone": "+91 9845012345",
    "whatsapp": "+91 9845012345",
    "email": "aarav.sharma@example.in",
    "address": "12, MG Road, Bangalore, Karnataka 560001",
    "gstin": "29ABCDE1234F1Z5",
    "notes": "Premium villa cleaning client",
}
r = requests.post(f"{BASE}/clients", json=client_payload, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("id")
client_id = r.json().get("id") if ok else None
record("Create client", ok, f"status={r.status_code} id={client_id}")

# ---------------------------------------------------------------------------
# 5. Create invoice with editable per-item GST rates (CGST/SGST case)
# ---------------------------------------------------------------------------
inv_payload_intra = {
    "client_id": client_id,
    "items": [
        {
            "name": "Sofa Dry Cleaning",
            "description": "5-seater sofa foam cleaning",
            "sac_code": "9987",
            "unit": "Seat",
            "quantity": 5,
            "unit_price": 399,
            "discount_percent": 0,
            "gst_percent": 12,
            "taxable": True,
        },
        {
            "name": "Home Deep Cleaning",
            "description": "3 BHK deep clean",
            "sac_code": "9987",
            "unit": "BHK",
            "quantity": 3,
            "unit_price": 4999,
            "discount_percent": 0,
            "gst_percent": 18,
            "taxable": True,
        },
    ],
    "overall_discount_percent": 5,
    "is_interstate": False,
    "round_off_enabled": True,
    "notes": "Intrastate Karnataka cleaning",
    "terms": "Payment due in 7 days.",
}
r = requests.post(f"{BASE}/invoices", json=inv_payload_intra, headers=H, timeout=30)
ok = r.status_code == 200
inv_intra = r.json() if ok else {}
intra_id = inv_intra.get("id")
record("Create invoice (intrastate)", ok, f"status={r.status_code} id={intra_id}")

# Validate totals
cg = inv_intra.get("cgst_total", 0)
sg = inv_intra.get("sgst_total", 0)
ig = inv_intra.get("igst_total", 0)
gt = inv_intra.get("grand_total", 0)
checks = {
    "cgst>0": cg > 0,
    "sgst>0": sg > 0,
    "igst==0": ig == 0,
    "grand_total is integer (round-off)": float(gt).is_integer(),
}
ok = all(checks.values())
record("Intrastate totals split", ok, f"cgst={cg} sgst={sg} igst={ig} gt={gt} checks={checks}")

# ---------------------------------------------------------------------------
# 6. Create interstate invoice (IGST case)
# ---------------------------------------------------------------------------
inv_payload_inter = dict(inv_payload_intra)
inv_payload_inter["is_interstate"] = True
inv_payload_inter["notes"] = "Interstate Maharashtra cleaning"
r = requests.post(f"{BASE}/invoices", json=inv_payload_inter, headers=H, timeout=30)
ok = r.status_code == 200
inv_inter = r.json() if ok else {}
inter_id = inv_inter.get("id")
record("Create invoice (interstate)", ok, f"status={r.status_code} id={inter_id}")

cg = inv_inter.get("cgst_total", 0)
sg = inv_inter.get("sgst_total", 0)
ig = inv_inter.get("igst_total", 0)
checks = {"igst>0": ig > 0, "cgst==0": cg == 0, "sgst==0": sg == 0}
ok = all(checks.values())
record("Interstate totals split", ok, f"cgst={cg} sgst={sg} igst={ig} checks={checks}")

# ---------------------------------------------------------------------------
# 7. Invoice HTML (pre-signature)
# ---------------------------------------------------------------------------
r = requests.get(f"{BASE}/invoices/{intra_id}/html", headers=H, timeout=30)
ok_status = r.status_code == 200
html = r.json().get("html", "") if ok_status else ""
required_substrings = [
    "@page { size: A4",
    "page-break-inside: avoid",
    "TAX INVOICE",
    "R A B Enterprises",
    "Authorized Signatory",
    inv_intra.get("invoice_number", "__missing__"),
]
missing = [s for s in required_substrings if s not in html]
ok = ok_status and not missing
record("Invoice HTML contains required strings", ok, f"status={r.status_code} missing={missing}")

# ---------------------------------------------------------------------------
# 8. Save signature, then verify HTML contains <svg
# ---------------------------------------------------------------------------
sig_payload = {"type": "drawn", "paths": ["M10,10 L100,100"], "width": 320, "height": 140}
r = requests.post(f"{BASE}/auth/signature", json=sig_payload, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("success") is True
record("Save signature", ok, f"status={r.status_code} body={r.text[:200]}")

r = requests.get(f"{BASE}/invoices/{intra_id}/html", headers=H, timeout=30)
html2 = r.json().get("html", "") if r.status_code == 200 else ""
ok = "<svg" in html2
record("Signature SVG present in HTML", ok, f"contains_svg={ok}")

# ---------------------------------------------------------------------------
# 9. Dashboard stats
# ---------------------------------------------------------------------------
r = requests.get(f"{BASE}/dashboard/stats", headers=H, timeout=30)
ok_status = r.status_code == 200
body = r.json() if ok_status else {}
required_keys = ["today", "week", "month", "year", "total_clients", "total_invoices", "daily_revenue", "top_services"]
missing_keys = [k for k in required_keys if k not in body]
ok = ok_status and not missing_keys
record("Dashboard stats keys", ok, f"status={r.status_code} missing_keys={missing_keys}")

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
print("\n=== SUMMARY ===")
passed = sum(1 for _, ok, _ in results if ok)
failed = sum(1 for _, ok, _ in results if not ok)
for name, ok, detail in results:
    print(f"{'PASS' if ok else 'FAIL'} - {name}")
print(f"\nTOTAL: {passed} passed, {failed} failed")
sys.exit(0 if failed == 0 else 1)
