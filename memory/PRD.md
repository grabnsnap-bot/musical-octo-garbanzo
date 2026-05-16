# RAB Invoice Maker — Product Requirements Document (PRD)

## Overview
A production-grade, mobile-first **Indian GST invoice maker** for **R A B Enterprises** (rabenterprises.in), a premium doorstep cleaning services business in Bangalore. Built as a native React Native Expo app with FastAPI backend and MongoDB, designed to be wrapped for the Google Play Store and Apple App Store.

## Tech Stack
- **Frontend:** Expo SDK 54 (React Native 0.81), expo-router file-based routing, TypeScript
- **Backend:** FastAPI + Motor (MongoDB async) + bcrypt + PyJWT
- **Database:** MongoDB (collections: users, settings, clients, services, invoices, share_logs)
- **PDF Generation:** Backend renders premium HTML; frontend uses `expo-print` → PDF → `expo-sharing` for native share sheet (including WhatsApp).
- **Charts/Signature:** react-native-svg
- **Auth:** Secret-PIN access gate → JWT-based admin login → one-time digital signature setup. Bcrypt for password & PIN hashing. In-memory sliding-window rate limiting on /auth/login and /auth/verify-pin.

## Core Features Implemented
1. **Secret PIN access gate** (4-digit numeric keypad, hashed in DB)
2. **Admin login** (JWT, 24h expiry, bcrypt-hashed passwords)
3. **Digital signature setup** (draw on touch canvas OR upload image; stored as SVG paths or base64 in MongoDB; auto-rendered on every invoice PDF)
4. **Dashboard** with revenue (today/week/month/year), paid/pending split, 7-day line chart, top services, recent invoices, quick actions
5. **Clients management** — list, search, add, edit, delete, per-client invoice history with billed/paid/pending totals
6. **Services catalog** — 16 preloaded cleaning services (Home/Kitchen/Bathroom Deep Cleaning, Sofa, Carpet, Pest Control, etc.) with editable price, unit, GST%, SAC, taxable flag, active toggle
7. **Invoice builder** — client picker (bottom-sheet style modal), inline service picker, custom item support, qty/rate/discount per line, overall discount %, CGST+SGST / IGST toggle (intra vs interstate), round-off, notes & terms, payment status (pending/paid/partial), live preview totals, save as draft or final, auto invoice numbering (configurable prefix + zero-padding)
8. **Invoice preview** — premium Indian GST format rendered via WebView; supports duplicate, delete, mark-as-paid, WhatsApp share (opens wa.me with prefilled customizable template + native share sheet for PDF attachment), share via system share sheet, download PDF
9. **Reports** — date-range summary (revenue, paid, pending, GST tax, avg invoice), by payment status, top clients, top services, **CSV export**
10. **Settings** — Company profile (GSTIN, address, bank details, invoice numbering), Signature management, WhatsApp template, Security (change PIN & password)

## Default Credentials (seeded)
- PIN: `2026`
- Username: `admin`
- Password: `RabAdmin@123`
(see `/app/memory/test_credentials.md`)

## API surface (all under `/api`)
- `POST /auth/verify-pin`, `POST /auth/login`, `GET /auth/me`
- `POST /auth/signature`, `GET /auth/signature`, `DELETE /auth/signature`
- `POST /auth/change-pin`, `POST /auth/change-password`
- `GET/PUT /settings`
- `GET/POST /clients`, `GET/PUT/DELETE /clients/{id}`, `GET /clients/{id}/invoices`
- `GET/POST /services`, `PUT/DELETE /services/{id}`
- `GET /invoices`, `POST /invoices`, `GET/PUT/DELETE /invoices/{id}`
- `POST /invoices/{id}/duplicate`, `GET /invoices/{id}/html`, `POST /invoices/{id}/share-log`
- `GET /dashboard/stats`, `GET /reports/summary`, `GET /reports/csv`

## Smart business enhancement
- **Per-client cash-flow tab**: every client detail screen shows real-time billed/paid/pending totals + full invoice history with "+ New Invoice for client" CTA, helping the admin chase pending dues in one tap.

## App Store readiness
- Mobile-first, touch targets ≥44pt, safe-area aware
- Light theme only (premium feel)
- Permissions declared in `app.json` for media library access
- WhatsApp deep-link (`whatsapp://send`) with `wa.me` web fallback
- No web-only libraries used; React Native components throughout
