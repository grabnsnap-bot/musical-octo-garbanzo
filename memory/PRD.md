# RAB Invoice Maker — Product Requirements Document (PRD)

## Overview
Production-grade, mobile-first **Indian GST invoice maker** for **R A B Enterprises** (premium doorstep cleaning services, Bangalore). Built as a native React Native Expo app with FastAPI backend and MongoDB. App-store ready.

## Tech Stack
- **Frontend:** Expo SDK 54 (React Native 0.81), expo-router file-based routing, TypeScript, react-native-svg, expo-print, expo-sharing
- **Backend:** FastAPI + Motor (MongoDB async) + bcrypt + PyJWT + num2words + reportlab
- **Database:** MongoDB (collections: users, settings, clients, services, invoices, share_logs)
- **PDF:** Backend renders premium single-page HTML (`@page A4`, compact terms footer, logo, signature SVG) → frontend converts via `expo-print` → shares via native share sheet (incl. WhatsApp)
- **Auth:** Secret PIN gate → JWT admin login → one-time digital signature setup. Bcrypt for password & PIN. In-memory rate limiting on PIN/login.
- **Fonts:** Preloaded `Ionicons` + `Feather` via `useFonts` in root layout (fixes Android crash).

## Core Features
1. **Secret PIN access gate** (4-digit, hashed in DB)
2. **Admin login** (Email or Username + Password, JWT 24h)
3. **Digital signature capture** (cross-platform PanResponder-based touch canvas + image upload; stored as SVG paths or base64; auto-rendered on every invoice PDF)
4. **Dashboard** with brand logo, revenue (today/week/month/year), paid/pending split, 7-day chart, top services, recent invoices, quick actions
5. **Clients management** — list, search, add, edit, delete, per-client invoice history (billed/paid/pending totals)
6. **Services catalog** — 16 preloaded cleaning services (Home/Kitchen/Bathroom Deep Cleaning, Sofa, Carpet, Pest Control, Fan/Door/Fridge/Microwave Cleaning, etc.) with editable price/unit/GST%/SAC/taxable/active
7. **Invoice builder** with **inline Bill-To** (Name, Phone, WhatsApp, Address, Email, GSTIN — all optional). Optional "Use saved client" picker. "Save customer to client list" switch. Service picker, custom items, qty/rate/discount/GST% editable per line, CGST+SGST or IGST toggle, overall discount %, round-off, notes & terms, payment status, live preview totals, save as draft or final, auto invoice numbering
8. **Single-page Indian GST PDF preview** (WebView render, A4 page CSS, compact terms footer, brand logo, signature). Supports duplicate, delete, mark-as-paid.
9. **WhatsApp sharing** — opens `wa.me` with prefilled customizable template + native share sheet for PDF attachment, with web fallback.
10. **Reports** — date-range totals (revenue, paid, pending, tax, avg invoice), by status, top clients, top services, CSV export.
11. **Settings** — Company Profile (name, GSTIN, address, **logo upload**, bank details, invoice numbering), WhatsApp template, Signature management, Security (change PIN & password).
12. **Yellow accent** + the user's actual brand logo embedded throughout (splash, login, dashboard header, invoice PDF) for visual brand consistency.

## Default Credentials (seeded)
- PIN: `2026`
- Username: `admin`
- Password: `RabAdmin@123`
(see `/app/memory/test_credentials.md`)

## API surface (all under `/api`)
- Auth: `verify-pin`, `login`, `me`, `signature` (CRUD), `change-pin`, `change-password`
- `GET/PUT /settings`
- `clients` CRUD + `clients/{id}/invoices`
- `services` CRUD
- `invoices` CRUD + duplicate + html + share-log
- `dashboard/stats`, `reports/summary`, `reports/csv`

## Smart business enhancement
- **Walk-in Customer flow:** Admin can create an invoice in under 30 seconds for a one-off customer without saving them as a permanent client. If they fill in details, the customer can be saved with a single tap (toggle). Per-client cash-flow shows billed/paid/pending totals on the client detail screen with a "+ New Invoice for client" CTA — perfect for chasing pending dues in one tap.

## App Store readiness
- Mobile-first; touch targets ≥44pt; safe-area aware; iOS + Android; preloaded vector icons; permissions declared (photo library for signature/logo upload); deep-link `whatsapp://send` with `wa.me` web fallback.

## Iteration 2 changes (this session)
- ✅ Fixed signature drawing (PanResponder rewrite — Android now records continuous strokes)
- ✅ Embedded user's brand logo (splash, login, dashboard header, invoice PDF)
- ✅ Added yellow accent color tokens
- ✅ Replaced "Select client" modal with inline Bill-To fields in invoice builder
- ✅ Optional customer fields (Walk-in flow); "Save to client list" switch
- ✅ Single-page Indian GST PDF with `@page A4`, compact terms footer
- ✅ Logo upload in Settings → Company Profile (saved to `settings.logo_base64`, used on every PDF)
- ✅ Per-line editable GST% (per-item taxes per user's choice)
- ✅ Email-style login label
- ✅ Tab `testIDs` (tab-dashboard/invoices/clients/services/settings)
- ✅ Preloaded Ionicons/Feather fonts in root layout (fixes Android "Font file empty" crash)
- ✅ 30/30 backend pytest tests passing; full UI flow verified end-to-end
