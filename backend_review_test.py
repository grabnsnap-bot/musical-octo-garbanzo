"""
Regression test: Google Review CTA banner in invoice HTML.
"""
import sys
from pathlib import Path
import requests

ENV_PATH = Path("/app/frontend/.env")
BACKEND_URL = None
for line in ENV_PATH.read_text().splitlines():
    if line.startswith("EXPO_PUBLIC_BACKEND_URL"):
        BACKEND_URL = line.split("=", 1)[1].strip().strip('"').strip("'")
        break
assert BACKEND_URL, "EXPO_PUBLIC_BACKEND_URL missing"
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

# Auth
r = requests.post(f"{BASE}/auth/verify-pin", json={"pin": PIN}, timeout=30)
record("PIN verify", r.status_code == 200 and r.json().get("success"), f"status={r.status_code}")

r = requests.post(f"{BASE}/auth/login", json={"username": ADMIN_USER, "password": ADMIN_PASS}, timeout=30)
token = r.json().get("access_token")
record("Login", bool(token), f"status={r.status_code}")
if not token:
    sys.exit(1)
H = {"Authorization": f"Bearer {token}"}

# ============================================================
# 1. GET /api/settings → verify new review_* keys
# ============================================================
r = requests.get(f"{BASE}/settings", headers=H, timeout=30)
s = r.json() if r.status_code == 200 else {}
review_url = s.get("review_url", "")
review_incentive_text = s.get("review_incentive_text", "")
review_show = s.get("review_show")
checks = {
    "review_url present": review_url == "https://g.page/r/CcYBIpbuYoWCEAI/review",
    "review_incentive contains '5% off'": "5% off" in review_incentive_text,
    "review_show == true": review_show is True,
}
ok = all(checks.values())
record("Settings includes review fields", ok,
       f"review_url={review_url!r}, incentive={review_incentive_text!r}, show={review_show}, checks={checks}")

# preserve original to restore later
orig_incentive = review_incentive_text
orig_show = review_show

# ============================================================
# 2. PUT /api/settings — update review_incentive_text
# ============================================================
new_incentive = "TEST INCENTIVE — get 7% off"
r = requests.put(f"{BASE}/settings", json={"review_incentive_text": new_incentive}, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("review_incentive_text") == new_incentive
record("PUT settings updates review_incentive_text", ok,
       f"status={r.status_code} echoed={r.json().get('review_incentive_text')!r}")

# Restore
r = requests.put(f"{BASE}/settings", json={"review_incentive_text": orig_incentive}, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("review_incentive_text") == orig_incentive
record("Restore review_incentive_text", ok, f"status={r.status_code}")

# ============================================================
# 3. Create client + invoice, fetch HTML, check review banner pieces
# ============================================================
client_payload = {
    "name": "Rohan Mehta",
    "phone": "+91 9900112233",
    "whatsapp": "+91 9900112233",
    "email": "rohan.mehta@example.in",
    "address": "45 Brigade Road, Bengaluru 560025",
    "gstin": "29AAACR1234E1ZX",
    "notes": "Review banner regression test client",
}
r = requests.post(f"{BASE}/clients", json=client_payload, headers=H, timeout=30)
client_id = r.json().get("id")
record("Create client", bool(client_id), f"status={r.status_code} id={client_id}")

inv_payload = {
    "client_id": client_id,
    "items": [
        {
            "name": "Premium Sofa Cleaning",
            "description": "Deep foam wash for 3-seater sofa",
            "sac_code": "9987",
            "unit": "Service",
            "quantity": 1,
            "unit_price": 4999,
            "discount_percent": 0,
            "gst_percent": 18,
            "taxable": True,
        }
    ],
    "overall_discount_percent": 0,
    "is_interstate": False,
    "round_off_enabled": True,
    "notes": "Review CTA regression",
    "terms": "Payment due in 7 days.",
}
r = requests.post(f"{BASE}/invoices", json=inv_payload, headers=H, timeout=30)
inv = r.json() if r.status_code == 200 else {}
inv_id = inv.get("id")
record("Create invoice", bool(inv_id), f"status={r.status_code} id={inv_id} gt={inv.get('grand_total')}")

r = requests.get(f"{BASE}/invoices/{inv_id}/html", headers=H, timeout=30)
html = r.json().get("html", "") if r.status_code == 200 else ""

required = [
    "class='review'",
    "https://g.page/r/CcYBIpbuYoWCEAI/review",
    "data:image/png;base64",
    "Scan to Review",
    "5% off",
    "★★★★★",
]
missing = [s for s in required if s not in html]
ok = r.status_code == 200 and not missing
record("Invoice HTML contains review CTA banner", ok, f"status={r.status_code} missing={missing}")

# ============================================================
# 4. Toggle review_show=false → new invoice HTML should NOT include banner
# ============================================================
r = requests.put(f"{BASE}/settings", json={"review_show": False}, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("review_show") is False
record("PUT review_show=false", ok, f"status={r.status_code} review_show={r.json().get('review_show')}")

# Create a fresh invoice to ensure fresh snapshot
r = requests.post(f"{BASE}/invoices", json=inv_payload, headers=H, timeout=30)
inv2 = r.json() if r.status_code == 200 else {}
inv2_id = inv2.get("id")
record("Create invoice (banner hidden)", bool(inv2_id), f"status={r.status_code} id={inv2_id}")

r = requests.get(f"{BASE}/invoices/{inv2_id}/html", headers=H, timeout=30)
html2 = r.json().get("html", "") if r.status_code == 200 else ""
ok = r.status_code == 200 and "class='review'" not in html2
record("Banner absent when review_show=false", ok,
       f"status={r.status_code} has_review_class={'class=' + chr(39) + 'review' + chr(39) in html2}")

# ============================================================
# 5. Restore review_show=true
# ============================================================
r = requests.put(f"{BASE}/settings", json={"review_show": True}, headers=H, timeout=30)
ok = r.status_code == 200 and r.json().get("review_show") is True
record("Restore review_show=true", ok, f"status={r.status_code} review_show={r.json().get('review_show')}")

# Sanity: re-fetch settings, verify all original values back
r = requests.get(f"{BASE}/settings", headers=H, timeout=30)
s2 = r.json() if r.status_code == 200 else {}
ok = (s2.get("review_show") is True
      and s2.get("review_incentive_text") == orig_incentive
      and s2.get("review_url") == "https://g.page/r/CcYBIpbuYoWCEAI/review")
record("Settings restored to original", ok,
       f"show={s2.get('review_show')} incentive={s2.get('review_incentive_text')!r} url={s2.get('review_url')!r}")

# ============================================================
print("\n=== SUMMARY ===")
passed = sum(1 for _, ok, _ in results if ok)
failed = sum(1 for _, ok, _ in results if not ok)
for name, ok, _ in results:
    print(f"{'PASS' if ok else 'FAIL'} - {name}")
print(f"\nTOTAL: {passed} passed, {failed} failed")
sys.exit(0 if failed == 0 else 1)
