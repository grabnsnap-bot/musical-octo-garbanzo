"""
RAB Invoice Maker — Backend
FastAPI + MongoDB (Motor). All routes prefixed with /api.
Authentication: secret PIN gate + JWT-based admin login.
"""
from __future__ import annotations

import csv
import io
import logging
import os
import re
import time
import uuid
from datetime import datetime, timedelta, timezone, date
from pathlib import Path
from typing import Any, Dict, List, Optional

import bcrypt
import jwt
import qrcode
import base64
from io import BytesIO
from dotenv import load_dotenv
from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    HTTPException,
    Query,
    Request,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorClient
from num2words import num2words
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------------------------------------------------------------------------
# Config & DB
# ---------------------------------------------------------------------------

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ.get("DB_NAME", "rab_invoice_maker")
JWT_SECRET = os.environ.get("JWT_SECRET", "rab-invoice-maker-jwt-secret-change-me-please-2026")
JWT_ALGO = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

DEFAULT_PIN = os.environ.get("DEFAULT_PIN", "2026")
DEFAULT_ADMIN_USERNAME = os.environ.get("DEFAULT_ADMIN_USERNAME", "admin")
DEFAULT_ADMIN_PASSWORD = os.environ.get("DEFAULT_ADMIN_PASSWORD", "RabAdmin@123")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("rab")

# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(subject: str, extra: Optional[Dict[str, Any]] = None) -> str:
    payload: Dict[str, Any] = {
        "sub": subject,
        "iat": utcnow(),
        "exp": utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_token(token: str) -> Dict[str, Any]:
    return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])


_rate_buckets: Dict[str, List[float]] = {}


def rate_limit(key: str, limit: int, window_seconds: int) -> bool:
    now = time.time()
    bucket = _rate_buckets.setdefault(key, [])
    while bucket and bucket[0] < now - window_seconds:
        bucket.pop(0)
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------


class PinRequest(BaseModel):
    pin: str


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    has_signature: bool


class UserPublic(BaseModel):
    username: str
    has_signature: bool


class SignaturePayload(BaseModel):
    type: str  # "drawn" | "uploaded"
    paths: Optional[List[str]] = None
    image_base64: Optional[str] = None
    width: float = 320
    height: float = 140


class ClientModel(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str = ""
    whatsapp: str = ""
    email: str = ""
    address: str = ""
    gstin: str = ""
    notes: str = ""
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ClientCreate(BaseModel):
    name: str
    phone: str = ""
    whatsapp: str = ""
    email: str = ""
    address: str = ""
    gstin: str = ""
    notes: str = ""


class ServiceModel(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    description: str = ""
    unit: str = "Service"
    price: float = 0.0
    gst_percent: float = 18.0
    taxable: bool = True
    sac_code: str = "9987"
    default_discount_percent: float = 0.0
    active: bool = True
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class ServiceCreate(BaseModel):
    name: str
    description: str = ""
    unit: str = "Service"
    price: float = 0.0
    gst_percent: float = 18.0
    taxable: bool = True
    sac_code: str = "9987"
    default_discount_percent: float = 0.0
    active: bool = True


class InvoiceItem(BaseModel):
    service_id: Optional[str] = None
    name: str
    description: str = ""
    sac_code: str = ""
    unit: str = "Service"
    quantity: float = 1.0
    unit_price: float = 0.0
    discount_percent: float = 0.0
    gst_percent: float = 18.0
    cgst_percent: Optional[float] = None  # if None, derived from gst_percent (intrastate)
    sgst_percent: Optional[float] = None  # if None, derived from gst_percent (intrastate)
    igst_percent: Optional[float] = None  # if None, derived from gst_percent (interstate)
    taxable: bool = True


class InvoiceCreate(BaseModel):
    client_id: str
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    items: List[InvoiceItem]
    overall_discount_percent: float = 0.0
    is_interstate: bool = False
    notes: str = ""
    terms: str = ""
    payment_status: str = "pending"
    payment_mode: str = ""
    amount_paid: float = 0.0
    round_off_enabled: bool = True
    status: str = "final"


class InvoiceUpdate(InvoiceCreate):
    pass


def calc_invoice_totals(items: List[Dict[str, Any]], overall_discount_percent: float, is_interstate: bool, round_off_enabled: bool) -> Dict[str, Any]:
    line_subtotal = 0.0
    line_discount = 0.0
    cgst_total = 0.0
    sgst_total = 0.0
    igst_total = 0.0
    taxable_total = 0.0
    computed_items = []
    for it in items:
        qty = float(it.get("quantity") or 0)
        price = float(it.get("unit_price") or 0)
        line_amount = qty * price
        disc_pct = float(it.get("discount_percent") or 0)
        disc_amount = line_amount * disc_pct / 100.0
        line_after_disc = line_amount - disc_amount
        line_subtotal += line_amount
        line_discount += disc_amount
        computed_items.append({
            **it,
            "line_amount": round(line_amount, 2),
            "line_discount_amount": round(disc_amount, 2),
            "taxable_amount": round(line_after_disc, 2),
        })

    after_line_disc = line_subtotal - line_discount
    overall_disc_amount = after_line_disc * (overall_discount_percent or 0) / 100.0
    factor = ((after_line_disc - overall_disc_amount) / after_line_disc) if after_line_disc > 0 else 1.0

    for it in computed_items:
        adj_taxable = it["taxable_amount"] * factor if it.get("taxable", True) else 0.0
        gst_pct = float(it.get("gst_percent") or 0)
        gst_amt = adj_taxable * gst_pct / 100.0
        it["final_taxable_amount"] = round(adj_taxable, 2)
        if is_interstate:
            it["cgst"] = 0.0
            it["sgst"] = 0.0
            it["igst"] = round(gst_amt, 2)
            igst_total += gst_amt
        else:
            it["cgst"] = round(gst_amt / 2.0, 2)
            it["sgst"] = round(gst_amt / 2.0, 2)
            it["igst"] = 0.0
            cgst_total += gst_amt / 2.0
            sgst_total += gst_amt / 2.0
        taxable_total += adj_taxable

    total_tax = cgst_total + sgst_total + igst_total
    grand_total_raw = (after_line_disc - overall_disc_amount) + total_tax
    if round_off_enabled:
        grand_total = round(grand_total_raw)
        round_off = grand_total - grand_total_raw
    else:
        grand_total = grand_total_raw
        round_off = 0.0

    return {
        "items": computed_items,
        "subtotal": round(line_subtotal, 2),
        "line_discount_total": round(line_discount, 2),
        "overall_discount_amount": round(overall_disc_amount, 2),
        "taxable_total": round(taxable_total, 2),
        "cgst_total": round(cgst_total, 2),
        "sgst_total": round(sgst_total, 2),
        "igst_total": round(igst_total, 2),
        "tax_total": round(total_tax, 2),
        "round_off": round(round_off, 2),
        "grand_total": round(grand_total, 2),
    }


def number_to_indian_words(amount: float) -> str:
    try:
        rupees = int(amount)
        paise = int(round((amount - rupees) * 100))
        words = num2words(rupees, lang="en_IN").title()
        result = f"{words} Rupees"
        if paise:
            result += f" and {num2words(paise, lang='en_IN').title()} Paise"
        return result + " Only"
    except Exception:
        return f"INR {amount:.2f}"


# ---------------------------------------------------------------------------
# Auth dependency
# ---------------------------------------------------------------------------


async def get_current_user(request: Request) -> Dict[str, Any]:
    auth = request.headers.get("authorization") or request.headers.get("Authorization")
    if not auth or not auth.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = auth.split(" ", 1)[1].strip()
    try:
        payload = decode_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    username = payload.get("sub")
    if not username:
        raise HTTPException(status_code=401, detail="Invalid token subject")
    user = await db.users.find_one({"username": username}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------------------------------------------------------------------------
# Seed defaults
# ---------------------------------------------------------------------------

DEFAULT_SERVICES = [
    {"name": "Home Deep Cleaning", "description": "Comprehensive deep cleaning for full home", "price": 4999, "unit": "BHK"},
    {"name": "Kitchen Deep Cleaning", "description": "Detailed kitchen cleaning including chimney & cabinets", "price": 2499},
    {"name": "Bathroom Deep Cleaning", "description": "Tile, fittings and floor deep cleaning", "price": 999},
    {"name": "Sofa Dry Cleaning", "description": "Foam-based sofa cleaning per seat", "price": 399, "unit": "Seat"},
    {"name": "Carpet Cleaning", "description": "Carpet shampoo & vacuum", "price": 25, "unit": "Sqft"},
    {"name": "Mattress Cleaning", "description": "Mattress dust extraction & dry cleaning", "price": 799, "unit": "Piece"},
    {"name": "Office Cleaning Service", "description": "Commercial office space cleaning", "price": 6, "unit": "Sqft"},
    {"name": "High Rise Glass / Facade Cleaning", "description": "External facade & glass cleaning", "price": 35, "unit": "Sqft"},
    {"name": "Pest Control Services", "description": "General pest control treatment", "price": 1499},
    {"name": "Fan Cleaning", "description": "Per fan dust removal & wipe", "price": 99, "unit": "Piece"},
    {"name": "Door Cleaning", "description": "Per door clean & polish", "price": 149, "unit": "Piece"},
    {"name": "Single Door Fridge Cleaning", "description": "Single door refrigerator inside & outside cleaning", "price": 499},
    {"name": "Double Door Fridge Cleaning", "description": "Double door refrigerator deep cleaning", "price": 799},
    {"name": "Balcony Cleaning", "description": "Balcony deep cleaning per area", "price": 599},
    {"name": "Microwave Cleaning", "description": "Microwave inside & outside cleaning", "price": 299, "unit": "Piece"},
    {"name": "Utensils Removal & Replacement", "description": "Removal & replacement during kitchen cleaning", "price": 499},
]


DEFAULT_COMPANY_SETTINGS = {
    "company_name": "R A B Enterprises",
    "tagline": "Premium Doorstep Cleaning Services",
    "address_line1": "Bangalore, Karnataka",
    "address_line2": "India",
    "phone": "",
    "email": "hello@rabenterprises.in",
    "website": "rabenterprises.in",
    "gstin": "",
    "pan": "",
    "logo_base64": "",
    "bank_name": "",
    "bank_account_number": "",
    "bank_ifsc": "",
    "bank_branch": "",
    "upi_id": "",
    "invoice_prefix": "RAB",
    "invoice_next_number": 1,
    "invoice_padding": 4,
    "default_terms": "1. Payment due on receipt of invoice.\n2. Services once delivered cannot be returned.\n3. All disputes subject to Bangalore jurisdiction.",
    "default_notes": "Thank you for choosing R A B Enterprises.",
    "default_gst_percent": 18.0,
    "default_state": "Karnataka",
    "whatsapp_template": "Namaste {client_name} 🙏\n\nThank you for choosing *R A B Enterprises* for your cleaning service.\n\nPlease find attached your tax invoice *{invoice_number}* for ₹{grand_total}.\n\nWe appreciate your business and look forward to serving you again.\n\n— Team RAB Enterprises",
    "review_url": "https://g.page/r/CcYBIpbuYoWCEAI/review",
    "review_incentive_text": "Loved our service? Leave a Google review and get 5% off your next invoice!",
    "review_show": True,
}


async def seed_defaults():
    if not await db.users.find_one({"username": DEFAULT_ADMIN_USERNAME}):
        await db.users.insert_one({
            "username": DEFAULT_ADMIN_USERNAME,
            "password_hash": hash_password(DEFAULT_ADMIN_PASSWORD),
            "pin_hash": hash_password(DEFAULT_PIN),
            "has_signature": False,
            "signature": None,
            "created_at": utcnow(),
            "updated_at": utcnow(),
        })
        logger.info("Seeded default admin user: %s", DEFAULT_ADMIN_USERNAME)

    if not await db.settings.find_one({"_key": "company"}):
        await db.settings.insert_one({"_key": "company", **DEFAULT_COMPANY_SETTINGS})
        logger.info("Seeded default company settings")
    else:
        # Backfill any new defaults missing on existing settings doc
        existing = await db.settings.find_one({"_key": "company"}) or {}
        missing = {k: v for k, v in DEFAULT_COMPANY_SETTINGS.items() if k not in existing}
        if missing:
            await db.settings.update_one({"_key": "company"}, {"$set": missing})
            logger.info("Backfilled missing settings keys: %s", list(missing.keys()))

    if await db.services.count_documents({}) == 0:
        for s in DEFAULT_SERVICES:
            svc = ServiceModel(
                name=s["name"],
                description=s.get("description", ""),
                price=float(s.get("price", 0)),
                gst_percent=float(s.get("gst_percent", 18.0)),
                sac_code=s.get("sac_code", "9987"),
                unit=s.get("unit", "Service"),
            )
            await db.services.insert_one(svc.dict())
        logger.info("Seeded %d default services", len(DEFAULT_SERVICES))


# ---------------------------------------------------------------------------
# App + Router
# ---------------------------------------------------------------------------

app = FastAPI(title="RAB Invoice Maker API")
api_router = APIRouter(prefix="/api")


@app.on_event("startup")
async def on_startup():
    await seed_defaults()


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


@api_router.get("/")
async def root():
    return {"app": "RAB Invoice Maker API", "ok": True}


# ---- AUTH ----

@api_router.post("/auth/verify-pin")
async def verify_pin(request: Request, body: PinRequest):
    ip = request.client.host if request.client else "anon"
    if not rate_limit(f"pin:{ip}", 8, 60):
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")
    user = await db.users.find_one({"username": DEFAULT_ADMIN_USERNAME}, {"_id": 0})
    if not user or not verify_password(body.pin, user.get("pin_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid PIN")
    pin_token = create_access_token(subject=DEFAULT_ADMIN_USERNAME, extra={"scope": "pin"})
    return {"success": True, "pin_token": pin_token}


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(request: Request, body: LoginRequest):
    ip = request.client.host if request.client else "anon"
    if not rate_limit(f"login:{ip}", 8, 60):
        raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")
    user = await db.users.find_one({"username": body.username}, {"_id": 0})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token(subject=user["username"])
    return TokenResponse(
        access_token=token,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        has_signature=bool(user.get("has_signature", False)),
    )


@api_router.get("/auth/me", response_model=UserPublic)
async def me(current_user=Depends(get_current_user)):
    return UserPublic(username=current_user["username"], has_signature=bool(current_user.get("has_signature", False)))


@api_router.post("/auth/signature")
async def save_signature(body: SignaturePayload, current_user=Depends(get_current_user)):
    if body.type not in ("drawn", "uploaded"):
        raise HTTPException(status_code=400, detail="Invalid signature type")
    sig_doc = {
        "type": body.type,
        "paths": body.paths or [],
        "image_base64": body.image_base64 or "",
        "width": body.width,
        "height": body.height,
        "updated_at": utcnow(),
    }
    await db.users.update_one(
        {"username": current_user["username"]},
        {"$set": {"signature": sig_doc, "has_signature": True, "updated_at": utcnow()}},
    )
    return {"success": True}


@api_router.get("/auth/signature")
async def get_signature(current_user=Depends(get_current_user)):
    user = await db.users.find_one({"username": current_user["username"]}, {"_id": 0, "signature": 1})
    sig = (user or {}).get("signature")
    if not sig:
        return {"has_signature": False, "signature": None}
    return {"has_signature": True, "signature": sig}


@api_router.delete("/auth/signature")
async def delete_signature(current_user=Depends(get_current_user)):
    await db.users.update_one(
        {"username": current_user["username"]},
        {"$set": {"signature": None, "has_signature": False, "updated_at": utcnow()}},
    )
    return {"success": True}


@api_router.post("/auth/change-pin")
async def change_pin(body: dict, current_user=Depends(get_current_user)):
    new_pin = (body or {}).get("new_pin", "")
    current_pin = (body or {}).get("current_pin", "")
    if not new_pin or len(new_pin) < 4:
        raise HTTPException(status_code=400, detail="PIN must be at least 4 digits")
    user = await db.users.find_one({"username": current_user["username"]})
    if not verify_password(current_pin, user.get("pin_hash", "")):
        raise HTTPException(status_code=401, detail="Current PIN is incorrect")
    await db.users.update_one(
        {"username": current_user["username"]},
        {"$set": {"pin_hash": hash_password(new_pin), "updated_at": utcnow()}},
    )
    return {"success": True}


@api_router.post("/auth/change-password")
async def change_password(body: dict, current_user=Depends(get_current_user)):
    new_pw = (body or {}).get("new_password", "")
    current_pw = (body or {}).get("current_password", "")
    if len(new_pw) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    user = await db.users.find_one({"username": current_user["username"]})
    if not verify_password(current_pw, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Current password is incorrect")
    await db.users.update_one(
        {"username": current_user["username"]},
        {"$set": {"password_hash": hash_password(new_pw), "updated_at": utcnow()}},
    )
    return {"success": True}


# ---- SETTINGS ----

@api_router.get("/settings")
async def get_settings(current_user=Depends(get_current_user)):
    doc = await db.settings.find_one({"_key": "company"}, {"_id": 0, "_key": 0})
    return doc or {}


@api_router.put("/settings")
async def update_settings(body: dict, current_user=Depends(get_current_user)):
    body.pop("_id", None)
    body.pop("_key", None)
    await db.settings.update_one(
        {"_key": "company"},
        {"$set": {**body, "updated_at": utcnow()}},
        upsert=True,
    )
    return await db.settings.find_one({"_key": "company"}, {"_id": 0, "_key": 0}) or {}


# ---- CLIENTS ----

@api_router.get("/clients")
async def list_clients(q: Optional[str] = None, current_user=Depends(get_current_user)):
    query: Dict[str, Any] = {}
    if q:
        query = {"$or": [
            {"name": {"$regex": q, "$options": "i"}},
            {"phone": {"$regex": q, "$options": "i"}},
            {"whatsapp": {"$regex": q, "$options": "i"}},
            {"gstin": {"$regex": q, "$options": "i"}},
        ]}
    items = await db.clients.find(query, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items


@api_router.post("/clients")
async def create_client(body: ClientCreate, current_user=Depends(get_current_user)):
    if not body.name:
        raise HTTPException(status_code=400, detail="Client name required")
    cli = ClientModel(**body.dict())
    await db.clients.insert_one(cli.dict())
    return cli.dict()


@api_router.get("/clients/{client_id}")
async def get_client(client_id: str, current_user=Depends(get_current_user)):
    c = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Client not found")
    return c


@api_router.put("/clients/{client_id}")
async def update_client(client_id: str, body: ClientCreate, current_user=Depends(get_current_user)):
    res = await db.clients.update_one({"id": client_id}, {"$set": {**body.dict(), "updated_at": utcnow()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Client not found")
    return await db.clients.find_one({"id": client_id}, {"_id": 0})


@api_router.delete("/clients/{client_id}")
async def delete_client(client_id: str, current_user=Depends(get_current_user)):
    await db.clients.delete_one({"id": client_id})
    return {"success": True}


@api_router.get("/clients/{client_id}/invoices")
async def list_client_invoices(client_id: str, current_user=Depends(get_current_user)):
    items = await db.invoices.find({"client_id": client_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    paid = sum((i.get("amount_paid") or 0) for i in items)
    billed = sum((i.get("grand_total") or 0) for i in items)
    return {
        "invoices": items,
        "totals": {"billed": round(billed, 2), "paid": round(paid, 2), "pending": round(billed - paid, 2), "count": len(items)},
    }


# ---- SERVICES ----

@api_router.get("/services")
async def list_services(active_only: bool = False, current_user=Depends(get_current_user)):
    q = {"active": True} if active_only else {}
    items = await db.services.find(q, {"_id": 0}).sort("name", 1).to_list(1000)
    return items


@api_router.post("/services")
async def create_service(body: ServiceCreate, current_user=Depends(get_current_user)):
    svc = ServiceModel(**body.dict())
    await db.services.insert_one(svc.dict())
    return svc.dict()


@api_router.put("/services/{service_id}")
async def update_service(service_id: str, body: ServiceCreate, current_user=Depends(get_current_user)):
    res = await db.services.update_one({"id": service_id}, {"$set": {**body.dict(), "updated_at": utcnow()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Service not found")
    return await db.services.find_one({"id": service_id}, {"_id": 0})


@api_router.delete("/services/{service_id}")
async def delete_service(service_id: str, current_user=Depends(get_current_user)):
    await db.services.delete_one({"id": service_id})
    return {"success": True}


# ---- INVOICES ----

async def _next_invoice_number() -> str:
    settings = await db.settings.find_one({"_key": "company"}) or {}
    prefix = settings.get("invoice_prefix", "RAB")
    n = int(settings.get("invoice_next_number", 1))
    padding = int(settings.get("invoice_padding", 4))
    year = datetime.now().year
    number = f"{prefix}-{year}-{str(n).zfill(padding)}"
    await db.settings.update_one({"_key": "company"}, {"$set": {"invoice_next_number": n + 1}})
    return number


async def _build_invoice_doc(body: InvoiceCreate, existing: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    client_doc = await db.clients.find_one({"id": body.client_id}, {"_id": 0})
    if not client_doc:
        raise HTTPException(status_code=400, detail="Client not found")
    settings = await db.settings.find_one({"_key": "company"}, {"_id": 0, "_key": 0}) or {}
    items_dicts = [i.dict() if hasattr(i, "dict") else dict(i) for i in body.items]
    totals = calc_invoice_totals(items_dicts, body.overall_discount_percent, body.is_interstate, body.round_off_enabled)
    inv_no = body.invoice_number or (existing and existing.get("invoice_number")) or await _next_invoice_number()
    inv_date = body.invoice_date or datetime.now().date().isoformat()
    due_date = body.due_date or inv_date
    grand_total = totals["grand_total"]
    amount_in_words = number_to_indian_words(grand_total)

    doc = {
        "id": existing["id"] if existing else str(uuid.uuid4()),
        "invoice_number": inv_no,
        "invoice_date": inv_date,
        "due_date": due_date,
        "client_id": body.client_id,
        "client_snapshot": client_doc,
        "company_snapshot": settings,
        "items": totals["items"],
        "overall_discount_percent": body.overall_discount_percent,
        "is_interstate": body.is_interstate,
        "subtotal": totals["subtotal"],
        "line_discount_total": totals["line_discount_total"],
        "overall_discount_amount": totals["overall_discount_amount"],
        "taxable_total": totals["taxable_total"],
        "cgst_total": totals["cgst_total"],
        "sgst_total": totals["sgst_total"],
        "igst_total": totals["igst_total"],
        "tax_total": totals["tax_total"],
        "round_off": totals["round_off"],
        "grand_total": grand_total,
        "amount_in_words": amount_in_words,
        "notes": body.notes,
        "terms": body.terms,
        "payment_status": body.payment_status,
        "payment_mode": body.payment_mode,
        "amount_paid": body.amount_paid,
        "round_off_enabled": body.round_off_enabled,
        "status": body.status,
        "updated_at": utcnow(),
    }
    if not existing:
        doc["created_at"] = utcnow()
    return doc


@api_router.get("/invoices")
async def list_invoices(
    q: Optional[str] = None,
    status_f: Optional[str] = Query(None, alias="status"),
    payment_status: Optional[str] = None,
    client_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 200,
    current_user=Depends(get_current_user),
):
    query: Dict[str, Any] = {}
    if q:
        query["$or"] = [
            {"invoice_number": {"$regex": q, "$options": "i"}},
            {"client_snapshot.name": {"$regex": q, "$options": "i"}},
            {"client_snapshot.phone": {"$regex": q, "$options": "i"}},
        ]
    if status_f:
        query["status"] = status_f
    if payment_status:
        query["payment_status"] = payment_status
    if client_id:
        query["client_id"] = client_id
    if start_date:
        query.setdefault("invoice_date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("invoice_date", {})["$lte"] = end_date
    items = await db.invoices.find(query, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return items


@api_router.post("/invoices")
async def create_invoice(body: InvoiceCreate, current_user=Depends(get_current_user)):
    doc = await _build_invoice_doc(body)
    await db.invoices.insert_one(doc.copy())
    return await db.invoices.find_one({"id": doc["id"]}, {"_id": 0})


@api_router.get("/invoices/{invoice_id}")
async def get_invoice(invoice_id: str, current_user=Depends(get_current_user)):
    doc = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return doc


@api_router.put("/invoices/{invoice_id}")
async def update_invoice(invoice_id: str, body: InvoiceUpdate, current_user=Depends(get_current_user)):
    existing = await db.invoices.find_one({"id": invoice_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Invoice not found")
    doc = await _build_invoice_doc(body, existing=existing)
    await db.invoices.update_one({"id": invoice_id}, {"$set": doc})
    return await db.invoices.find_one({"id": invoice_id}, {"_id": 0})


@api_router.delete("/invoices/{invoice_id}")
async def delete_invoice(invoice_id: str, current_user=Depends(get_current_user)):
    await db.invoices.delete_one({"id": invoice_id})
    return {"success": True}


@api_router.post("/invoices/{invoice_id}/duplicate")
async def duplicate_invoice(invoice_id: str, current_user=Depends(get_current_user)):
    src = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not src:
        raise HTTPException(status_code=404, detail="Invoice not found")
    items = [InvoiceItem(**i) for i in src.get("items", [])]
    body = InvoiceCreate(
        client_id=src["client_id"],
        items=items,
        overall_discount_percent=src.get("overall_discount_percent", 0),
        is_interstate=src.get("is_interstate", False),
        notes=src.get("notes", ""),
        terms=src.get("terms", ""),
        payment_status="pending",
        payment_mode=src.get("payment_mode", ""),
        amount_paid=0.0,
        round_off_enabled=src.get("round_off_enabled", True),
        status="draft",
    )
    doc = await _build_invoice_doc(body)
    await db.invoices.insert_one(doc.copy())
    return await db.invoices.find_one({"id": doc["id"]}, {"_id": 0})


@api_router.get("/invoices/{invoice_id}/html")
async def invoice_html(invoice_id: str, current_user=Depends(get_current_user)):
    doc = await db.invoices.find_one({"id": invoice_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Invoice not found")
    user = await db.users.find_one({"username": current_user["username"]}, {"_id": 0})
    signature = (user or {}).get("signature")
    html = render_invoice_html(doc, signature)
    return {"html": html, "filename": _invoice_filename(doc)}


def _invoice_filename(doc: Dict[str, Any]) -> str:
    safe_client = re.sub(r"[^A-Za-z0-9_-]+", "_", (doc.get("client_snapshot") or {}).get("name", "Client"))[:40]
    return f"{doc.get('invoice_number','INV')}_{safe_client}.pdf"


# ---- DASHBOARD ----

@api_router.get("/dashboard/stats")
async def dashboard_stats(current_user=Depends(get_current_user)):
    today = date.today().isoformat()
    week_start = (date.today() - timedelta(days=6)).isoformat()
    month_start = date.today().replace(day=1).isoformat()
    year_start = date.today().replace(month=1, day=1).isoformat()

    async def sum_q(filter_q: Dict[str, Any]) -> Dict[str, float]:
        agg = await db.invoices.aggregate([
            {"$match": filter_q},
            {"$group": {
                "_id": None,
                "count": {"$sum": 1},
                "revenue": {"$sum": "$grand_total"},
                "paid": {"$sum": "$amount_paid"},
            }},
        ]).to_list(1)
        if not agg:
            return {"count": 0, "revenue": 0.0, "paid": 0.0, "pending": 0.0}
        a = agg[0]
        return {
            "count": int(a.get("count", 0)),
            "revenue": float(a.get("revenue", 0)),
            "paid": float(a.get("paid", 0)),
            "pending": float(a.get("revenue", 0) - a.get("paid", 0)),
        }

    base = {"status": "final"}
    today_stats = await sum_q({**base, "invoice_date": today})
    week_stats = await sum_q({**base, "invoice_date": {"$gte": week_start}})
    month_stats = await sum_q({**base, "invoice_date": {"$gte": month_start}})
    year_stats = await sum_q({**base, "invoice_date": {"$gte": year_start}})

    total_clients = await db.clients.count_documents({})
    total_invoices = await db.invoices.count_documents({})
    recent = await db.invoices.find({}, {"_id": 0}).sort("created_at", -1).to_list(5)

    daily = []
    for i in range(6, -1, -1):
        d = (date.today() - timedelta(days=i)).isoformat()
        agg = await db.invoices.aggregate([
            {"$match": {"invoice_date": d, "status": "final"}},
            {"$group": {"_id": None, "total": {"$sum": "$grand_total"}}},
        ]).to_list(1)
        daily.append({"date": d, "revenue": float(agg[0]["total"]) if agg else 0.0})

    top_services_cur = db.invoices.aggregate([
        {"$match": {"invoice_date": {"$gte": month_start}, "status": "final"}},
        {"$unwind": "$items"},
        {"$group": {"_id": "$items.name", "count": {"$sum": "$items.quantity"}, "revenue": {"$sum": "$items.final_taxable_amount"}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 5},
    ])
    top_services = [{"name": r["_id"], "count": float(r["count"]), "revenue": float(r["revenue"])} for r in await top_services_cur.to_list(10)]

    return {
        "today": today_stats,
        "week": week_stats,
        "month": month_stats,
        "year": year_stats,
        "total_clients": total_clients,
        "total_invoices": total_invoices,
        "recent_invoices": recent,
        "daily_revenue": daily,
        "top_services": top_services,
    }


@api_router.get("/reports/summary")
async def reports_summary(start_date: Optional[str] = None, end_date: Optional[str] = None, current_user=Depends(get_current_user)):
    query: Dict[str, Any] = {"status": "final"}
    if start_date:
        query.setdefault("invoice_date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("invoice_date", {})["$lte"] = end_date

    agg = await db.invoices.aggregate([
        {"$match": query},
        {"$group": {
            "_id": None,
            "count": {"$sum": 1},
            "revenue": {"$sum": "$grand_total"},
            "paid": {"$sum": "$amount_paid"},
            "tax": {"$sum": "$tax_total"},
        }},
    ]).to_list(1)
    if agg:
        totals = {k: (float(v) if isinstance(v, (int, float)) else v) for k, v in agg[0].items() if k != "_id"}
    else:
        totals = {"count": 0, "revenue": 0.0, "paid": 0.0, "tax": 0.0}
    totals["pending"] = float(totals.get("revenue", 0)) - float(totals.get("paid", 0))
    totals["avg_invoice"] = float(totals.get("revenue", 0)) / max(int(totals.get("count", 0) or 0), 1)

    by_status_cur = db.invoices.aggregate([
        {"$match": query},
        {"$group": {"_id": "$payment_status", "count": {"$sum": 1}, "total": {"$sum": "$grand_total"}}},
    ])
    by_status = [{"status": r["_id"], "count": r["count"], "total": float(r["total"])} for r in await by_status_cur.to_list(10)]

    top_clients_cur = db.invoices.aggregate([
        {"$match": query},
        {"$group": {"_id": "$client_id", "name": {"$first": "$client_snapshot.name"}, "revenue": {"$sum": "$grand_total"}, "count": {"$sum": 1}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 5},
    ])
    top_clients = [{"id": r["_id"], "name": r.get("name", ""), "revenue": float(r["revenue"]), "count": r["count"]} for r in await top_clients_cur.to_list(10)]

    top_services_cur = db.invoices.aggregate([
        {"$match": query},
        {"$unwind": "$items"},
        {"$group": {"_id": "$items.name", "count": {"$sum": "$items.quantity"}, "revenue": {"$sum": "$items.final_taxable_amount"}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 5},
    ])
    top_services = [{"name": r["_id"], "count": float(r["count"]), "revenue": float(r["revenue"])} for r in await top_services_cur.to_list(10)]

    return {"totals": totals, "by_status": by_status, "top_clients": top_clients, "top_services": top_services}


@api_router.get("/reports/csv")
async def reports_csv(start_date: Optional[str] = None, end_date: Optional[str] = None, current_user=Depends(get_current_user)):
    query: Dict[str, Any] = {}
    if start_date:
        query.setdefault("invoice_date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("invoice_date", {})["$lte"] = end_date
    items = await db.invoices.find(query, {"_id": 0}).sort("invoice_date", -1).to_list(5000)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Invoice Number", "Date", "Client", "Phone", "GSTIN", "Subtotal", "Discount", "Taxable", "CGST", "SGST", "IGST", "Total", "Paid", "Pending", "Payment Status", "Status"])
    for it in items:
        cs = it.get("client_snapshot") or {}
        writer.writerow([
            it.get("invoice_number"), it.get("invoice_date"),
            cs.get("name", ""), cs.get("phone", ""), cs.get("gstin", ""),
            it.get("subtotal", 0),
            (it.get("line_discount_total", 0) or 0) + (it.get("overall_discount_amount", 0) or 0),
            it.get("taxable_total", 0), it.get("cgst_total", 0), it.get("sgst_total", 0), it.get("igst_total", 0),
            it.get("grand_total", 0), it.get("amount_paid", 0),
            (it.get("grand_total", 0) or 0) - (it.get("amount_paid", 0) or 0),
            it.get("payment_status", ""), it.get("status", ""),
        ])
    buf.seek(0)
    return Response(content=buf.getvalue(), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=invoices.csv"})


@api_router.post("/invoices/{invoice_id}/share-log")
async def log_share(invoice_id: str, body: dict, current_user=Depends(get_current_user)):
    await db.share_logs.insert_one({
        "id": str(uuid.uuid4()),
        "invoice_id": invoice_id,
        "channel": (body or {}).get("channel", "whatsapp"),
        "message": (body or {}).get("message", ""),
        "to": (body or {}).get("to", ""),
        "created_at": utcnow(),
    })
    return {"success": True}


# ---------------------------------------------------------------------------
# Invoice HTML renderer (used by expo-print on device)
# ---------------------------------------------------------------------------


def _fmt_inr(n: float) -> str:
    try:
        n = float(n)
    except Exception:
        n = 0.0
    neg = n < 0
    n = abs(n)
    integer = f"{int(n)}"
    decimal = f"{n - int(n):.2f}".split(".")[1]
    if len(integer) > 3:
        last3 = integer[-3:]
        rest = integer[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        integer = ",".join(groups) + "," + last3
    return ("-" if neg else "") + integer + "." + decimal


def _qr_base64(url: str, box_size: int = 6) -> str:
    """Generate a base64 PNG data-URL for a QR code pointing to `url`."""
    try:
        qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=box_size, border=2)
        qr.add_data(url)
        qr.make(fit=True)
        img = qr.make_image(fill_color="#0F172A", back_color="#FFFFFF")
        buf = BytesIO()
        img.save(buf, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception as e:
        logger.warning("QR generation failed for %s: %s", url, e)
        return ""


def render_invoice_html(inv: Dict[str, Any], signature: Optional[Dict[str, Any]]) -> str:
    company = inv.get("company_snapshot") or {}
    client_s = inv.get("client_snapshot") or {}
    items = inv.get("items") or []
    is_interstate = bool(inv.get("is_interstate"))

    # Default logo if none configured
    logo_src = company.get("logo_base64") or "https://customer-assets.emergentagent.com/job_invoicehub-rab/artifacts/jrg137dn_logo.png"

    sig_html = ""
    if signature:
        if signature.get("type") == "drawn" and signature.get("paths"):
            paths = signature.get("paths") or []
            w = signature.get("width", 320)
            h = signature.get("height", 140)
            paths_svg = "".join(
                f'<path d="{p}" stroke="#0F172A" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
                for p in paths
            )
            sig_html = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="140" height="60">{paths_svg}</svg>'
        elif signature.get("type") == "uploaded" and signature.get("image_base64"):
            img = signature["image_base64"]
            if not img.startswith("data:"):
                img = f"data:image/png;base64,{img}"
            sig_html = f'<img src="{img}" style="max-width:140px;max-height:60px;object-fit:contain"/>'

    items_rows = ""
    for idx, it in enumerate(items, start=1):
        if is_interstate:
            tax_cells = f"<td class='r'>{_fmt_inr(it.get('igst', 0))}</td>"
        else:
            tax_cells = (
                f"<td class='r'>{_fmt_inr(it.get('cgst', 0))}</td>"
                f"<td class='r'>{_fmt_inr(it.get('sgst', 0))}</td>"
            )
        items_rows += f"""
        <tr>
          <td class='c'>{idx}</td>
          <td>
            <div class='item-name'>{it.get('name','')}</div>
            {('<div class="item-desc">' + (it.get('description') or '') + '</div>') if it.get('description') else ''}
          </td>
          <td class='c'>{it.get('sac_code','')}</td>
          <td class='c'>{it.get('quantity', 0)}</td>
          <td class='r'>{_fmt_inr(it.get('unit_price', 0))}</td>
          <td class='r'>{it.get('discount_percent', 0)}%</td>
          <td class='r'>{_fmt_inr(it.get('final_taxable_amount', 0))}</td>
          <td class='c'>{it.get('gst_percent', 0)}%</td>
          {tax_cells}
        </tr>
        """

    if is_interstate:
        tax_header = "<th class='r'>IGST</th>"
        tax_summary = f"<tr><td>IGST</td><td>₹{_fmt_inr(inv.get('igst_total', 0))}</td></tr>"
    else:
        tax_header = "<th class='r'>CGST</th><th class='r'>SGST</th>"
        tax_summary = (
            f"<tr><td>CGST</td><td>₹{_fmt_inr(inv.get('cgst_total', 0))}</td></tr>"
            f"<tr><td>SGST</td><td>₹{_fmt_inr(inv.get('sgst_total', 0))}</td></tr>"
        )

    bank_html = ""
    if any(company.get(k) for k in ("bank_name", "bank_account_number", "bank_ifsc", "upi_id")):
        bank_html = f"""
        <div class='block'>
          <div class='block-title'>Bank Details</div>
          <div class='small'>
            {company.get('bank_name','')}
            {(' • A/C ' + company.get('bank_account_number','')) if company.get('bank_account_number') else ''}
            {(' • IFSC ' + company.get('bank_ifsc','')) if company.get('bank_ifsc') else ''}
            {(' • UPI ' + company.get('upi_id','')) if company.get('upi_id') else ''}
          </div>
        </div>
        """

    # Review CTA banner — big tappable link + QR + incentive
    review_html = ""
    review_url = (company.get("review_url") or "").strip()
    review_show = company.get("review_show", True)
    if review_url and review_show:
        review_incentive = company.get("review_incentive_text") or "Loved our service? Leave a Google review and get 5% off your next invoice!"
        qr_data = _qr_base64(review_url, box_size=5)
        qr_block = (
            f"<div><div class='review-qr'><img src='{qr_data}'/></div>"
            f"<div class='review-qr-label'>Scan to Review</div></div>"
        ) if qr_data else ""
        review_html = f"""
        <div class='review'>
          <div class='review-text'>
            <div class='review-headline'>⭐ Rate your experience <span class='stars'>★★★★★</span></div>
            <a class='review-url' href='{review_url}'>{review_url}</a>
            <div class='review-incentive'>{review_incentive}</div>
          </div>
          {qr_block}
        </div>
        """

    html = f"""
<!doctype html>
<html><head><meta charset='utf-8'/>
<style>
  @page {{ size: A4; margin: 10mm 9mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin:0; padding:0; }}
  body {{ font-family: -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif; color:#0F172A; padding:0; font-size:9.5px; background:#fff; line-height:1.4; }}
  .page {{ page-break-after: avoid; page-break-inside: avoid; }}
  .header, .title-row, .grid2, .items, .totals, .words, .block, .footer {{ page-break-inside: avoid; }}
  .accent-bar {{ height:5px; background:linear-gradient(90deg,#0369A1 0%,#06B6D4 45%,#FBBF24 100%); border-radius:2px; margin-bottom:8px; }}
  .header {{ display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0369A1; padding-bottom:8px; margin-bottom:10px; gap:12px; }}
  .company .name {{ font-size:19px; font-weight:800; color:#0369A1; letter-spacing:.3px; line-height:1.1; }}
  .company .tag {{ color:#92400E; font-size:9px; margin-top:2px; font-weight:600; background:#FEF3C7; display:inline-block; padding:1px 6px; border-radius:3px; }}
  .company .meta {{ margin-top:5px; line-height:1.35; color:#334155; font-size:9px; }}
  .logo {{ height:60px; max-width:140px; object-fit:contain; }}
  .title-row {{ display:flex; justify-content:space-between; align-items:center; }}
  .doc-title {{ font-size:15px; font-weight:800; color:#0F172A; letter-spacing:1.2px; background:#FEF3C7; padding:4px 10px; border-radius:4px; border-left:3px solid #FBBF24; }}
  .doc-meta {{ text-align:right; font-size:9px; color:#334155; }}
  .doc-meta .num {{ font-size:11px; font-weight:800; color:#0369A1; }}
  .grid2 {{ display:flex; gap:8px; margin:8px 0; }}
  .billto {{ flex:1; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:6px; padding:8px; font-size:9px; }}
  .block-title {{ font-size:8px; font-weight:700; letter-spacing:1px; color:#0369A1; text-transform:uppercase; margin-bottom:3px; }}
  .name-big {{ font-weight:700; font-size:11px; color:#0F172A; }}
  table.items {{ width:100%; border-collapse:collapse; margin-top:4px; font-size:9px; }}
  table.items thead th {{ background:#0369A1; color:#FFF; padding:7px 5px; text-align:left; font-size:8.5px; letter-spacing:.5px; text-transform:uppercase; }}
  table.items tbody tr:nth-child(even) td {{ background:#F8FAFC; }}
  table.items tbody td {{ padding:7px 5px; border-bottom:1px solid #F1F5F9; vertical-align:top; }}
  table.items td.r, table.items th.r {{ text-align:right; }}
  table.items td.c, table.items th.c {{ text-align:center; }}
  .item-name {{ font-weight:700; }}
  .item-desc {{ color:#64748B; font-size:8px; margin-top:1px; }}
  .totals {{ display:flex; justify-content:flex-end; margin-top:6px; }}
  table.summary {{ width:50%; border-collapse:collapse; font-size:9.5px; }}
  table.summary td {{ padding:3px 6px; }}
  table.summary tr td:first-child {{ color:#64748B; }}
  table.summary tr td:last-child {{ text-align:right; font-weight:600; }}
  table.summary tr.grand td {{ font-size:12px; font-weight:800; color:#0369A1; border-top:1.5px solid #0369A1; padding-top:5px; }}
  .words {{ background:#FEF3C7; border:1px dashed #F59E0B; padding:6px 10px; border-radius:6px; margin-top:6px; color:#92400E; font-style:italic; font-size:9px; }}
  .stamp {{ display:inline-block; padding:2px 8px; border-radius:6px; font-size:8px; font-weight:700; letter-spacing:.4px; text-transform:uppercase; }}
  .stamp.paid {{ background:#D1FAE5; color:#065F46; }}
  .stamp.pending {{ background:#FEF3C7; color:#92400E; }}
  .block {{ background:#F8FAFC; border:1px solid #E2E8F0; border-radius:6px; padding:6px 8px; font-size:8.5px; margin-top:6px; }}
  .footer {{ display:flex; justify-content:space-between; align-items:flex-end; margin-top:10px; padding-top:8px; border-top:1px solid #E2E8F0; }}
  .footer-terms {{ flex:1; padding-right:12px; color:#64748B; font-size:7.5px; line-height:1.3; }}
  .footer-terms .label {{ font-weight:700; color:#0369A1; text-transform:uppercase; letter-spacing:.6px; font-size:7px; margin-bottom:2px; }}
  .signature {{ text-align:center; min-width:160px; }}
  .signature .sig-box {{ min-height:55px; display:flex; align-items:center; justify-content:center; }}
  .signature .label {{ font-size:8px; color:#64748B; margin-top:2px; }}
  .signature .for-co {{ font-weight:700; color:#0F172A; font-size:9px; }}
  .small {{ font-size:8.5px; color:#334155; }}
  .review {{ margin-top:8px; background:linear-gradient(135deg,#FEF3C7 0%,#FDE68A 100%); border:2px solid #FBBF24; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:12px; page-break-inside:avoid; }}
  .review-text {{ flex:1; }}
  .review-headline {{ font-size:13px; font-weight:800; color:#92400E; letter-spacing:.2px; margin-bottom:3px; }}
  .review-headline .stars {{ color:#F59E0B; letter-spacing:1px; }}
  .review-url {{ display:block; font-size:14px; font-weight:800; color:#0369A1; text-decoration:underline; word-break:break-all; margin-top:4px; line-height:1.15; }}
  .review-incentive {{ font-size:8px; color:#78350F; margin-top:4px; font-style:italic; line-height:1.3; }}
  .review-qr {{ width:72px; height:72px; border:2px solid #FBBF24; border-radius:6px; background:#fff; padding:3px; flex-shrink:0; }}
  .review-qr img {{ width:100%; height:100%; display:block; }}
  .review-qr-label {{ text-align:center; font-size:7px; font-weight:700; color:#92400E; margin-top:2px; text-transform:uppercase; letter-spacing:.4px; }}
</style>
</head>
<body>
  <div class='page'>
    <div class='accent-bar'></div>
    <div class='header'>
      <div class='company' style='flex:1'>
        <div class='name'>{company.get('company_name','R A B Enterprises')}</div>
        <div class='tag'>{company.get('tagline','')}</div>
        <div class='meta'>
          {company.get('address_line1','')}{(', ' + company.get('address_line2','')) if company.get('address_line2') else ''}<br/>
          {('Phone: ' + company.get('phone','') + '  •  ') if company.get('phone') else ''}{('Email: ' + company.get('email','')) if company.get('email') else ''}<br/>
          {('GSTIN: ' + company.get('gstin','')) if company.get('gstin') else ''}
        </div>
      </div>
      <img class='logo' src='{logo_src}'/>
    </div>

    <div class='title-row'>
      <div class='doc-title'>TAX INVOICE</div>
      <div class='doc-meta'>
        <div class='num'>{inv.get('invoice_number','')}</div>
        <div>Date: {inv.get('invoice_date','')} • Due: {inv.get('due_date','')}</div>
        <div style='margin-top:3px'>
          <span class='stamp {"paid" if inv.get("payment_status")=="paid" else "pending"}'>{(inv.get('payment_status','pending') or 'pending').upper()}</span>
        </div>
      </div>
    </div>

    <div class='grid2'>
      <div class='billto'>
        <div class='block-title'>Bill To</div>
        <div class='name-big'>{client_s.get('name','')}</div>
        {('<div>' + client_s.get('address','') + '</div>') if client_s.get('address') else ''}
        {('<div>Ph: ' + client_s.get('phone','') + '</div>') if client_s.get('phone') else ''}
        {('<div>Email: ' + client_s.get('email','') + '</div>') if client_s.get('email') else ''}
        {('<div>GSTIN: ' + client_s.get('gstin','') + '</div>') if client_s.get('gstin') else ''}
      </div>
      <div class='billto'>
        <div class='block-title'>Service Provider</div>
        <div class='name-big'>{company.get('company_name','')}</div>
        <div>{company.get('address_line1','')}</div>
        {('<div>' + company.get('address_line2','') + '</div>') if company.get('address_line2') else ''}
        {('<div>GSTIN: ' + company.get('gstin','') + '</div>') if company.get('gstin') else ''}
        <div>State: {company.get('default_state','')}</div>
      </div>
    </div>

    <table class='items'>
      <thead>
        <tr>
          <th class='c' style='width:18px'>#</th>
          <th>Item / Description</th>
          <th class='c'>SAC</th>
          <th class='c'>Qty</th>
          <th class='r'>Rate</th>
          <th class='r'>Disc</th>
          <th class='r'>Taxable</th>
          <th class='c'>GST</th>
          {tax_header}
        </tr>
      </thead>
      <tbody>{items_rows}</tbody>
    </table>

    <div class='totals'>
      <table class='summary'>
        <tr><td>Subtotal</td><td>₹{_fmt_inr(inv.get('subtotal', 0))}</td></tr>
        {('<tr><td>Line Discount</td><td>-₹' + _fmt_inr(inv.get('line_discount_total', 0)) + '</td></tr>') if inv.get('line_discount_total') else ''}
        {('<tr><td>Overall Discount</td><td>-₹' + _fmt_inr(inv.get('overall_discount_amount', 0)) + '</td></tr>') if inv.get('overall_discount_amount') else ''}
        <tr><td>Taxable Total</td><td>₹{_fmt_inr(inv.get('taxable_total', 0))}</td></tr>
        {tax_summary}
        {('<tr><td>Round Off</td><td>₹' + _fmt_inr(inv.get('round_off', 0)) + '</td></tr>') if inv.get('round_off') else ''}
        <tr class='grand'><td>Grand Total</td><td>₹{_fmt_inr(inv.get('grand_total', 0))}</td></tr>
      </table>
    </div>

    <div class='words'><strong>In Words:</strong> {inv.get('amount_in_words','')}</div>

    {('<div class="block"><div class="block-title">Notes</div><div class="small">' + (inv.get('notes','') or company.get('default_notes','')) + '</div></div>') if (inv.get('notes') or company.get('default_notes')) else ''}
    {bank_html}
    {review_html}

    <div class='footer'>
      <div class='footer-terms'>
        <div class='label'>Terms &amp; Conditions</div>
        {(inv.get('terms','') or company.get('default_terms','')).replace(chr(10), ' • ')}
      </div>
      <div class='signature'>
        <div class='sig-box'>{sig_html}</div>
        <div class='label for-co'>For {company.get('company_name','R A B Enterprises')}</div>
        <div class='label'>Authorized Signatory</div>
      </div>
    </div>
  </div>
</body></html>
"""
    return html



# ---------------------------------------------------------------------------
# Mount router & CORS
# ---------------------------------------------------------------------------

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
