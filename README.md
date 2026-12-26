# EduCRM — Zero-Egress, DPDP-Ready Omnichannel Admission CRM

Built for **TAWG Creatology's problem statement at the NOVA '26 AI Hackathon, IIM Bangalore**.

India enrolled **4.5 crore** students in higher education (AISHE 2023–24), and every admission starts with a counsellor. Today, phone numbers leave the office on personal phones, leads get exported as spreadsheets, and conversations shatter across WhatsApp, calls, SMS, and email. With the **DPDP Act enforceable from 13 May 2027 (penalties up to ₹250 crore)**, **EduCRM** solves both challenges in one affordable, deployable Next.js App Router platform:

1. **No data leaves the office** — IP allowlist + admin-approved httpOnly device token (SHA-256 hashed server-side) + AES-256-GCM encryption at rest + masked-only API projections + dynamic live watermarking + zero export endpoints + per-user velocity caps + append-only SHA-256 hash-chained audit log.
2. **One CRM for every channel** — Calls, WhatsApp, SMS, Email, Web Chat, Video, and Walk-ins flow through **one masked server-side gateway** onto one unified student timeline.

---

## Architecture Diagram

```mermaid
flowchart TD
    Ext["External / Home IP<br/>or Unapproved Device"] -->|"Blocked & Logged"| MW["Next.js Middleware<br/>(Edge Runtime)"]
    Office["Registered Office Device<br/>(Office IP + httpOnly Cookie)"] --> MW
    Public["Prospective Student"] --> Intake["Public DPDP Intake Form<br/>(/intake → /api/leads/intake)"]

    MW -->|"HMAC-signed check"| Gate["/api/internal/gate<br/>(IP Allowlist + Hashed Device Token)"]
    Gate -->|"Deny"| Blocked["/blocked Screen +<br/>BlockedAttemptLog + AuditLog"]
    Gate -->|"Allow"| App["EduCRM App Router<br/>(RBAC: Counsellor / Team Lead / Manager / Admin)"]

    Intake --> Blind["AES-256-GCM Encrypt +<br/>HMAC-SHA256 Blind Index<br/>(Duplicate Check + Smart Allocation)"]
    Blind --> DB[("PostgreSQL<br/>(Prisma ORM)")]

    App --> API["REST APIs<br/>(Max 25/page · Rate Caps · Zero Export)"]
    API -->|"Masked Fields Only"| Browser["Watermarked Browser UI<br/>(Copy/Print Deterrence + DLP Logs)"]
    API --> GW["Unified Omnichannel Gateway<br/>(In-Memory Decrypt → Provider Adapter)"]
    GW --> Channels["Calls · WhatsApp · SMS · Email<br/>Web Chat · Video · Walk-ins"]
    API --> Audit["Append-Only AuditLog<br/>(SHA-256 prevHash → rowHash + PG Trigger)"]
    Audit --> DB
    API --> DB
```

---

## Key Capabilities & Creative Additions

- **Zero-Egress Network + Device Gate**
  - Every request passes `src/middleware.ts` → HMAC-signed `/api/internal/gate` (and defense-in-depth `requireApiAuth()` inside every route handler!).
  - Enforces **both** an admin-editable **Office IP Allowlist** (exact IPv4/IPv6 + CIDR) **and** an **approved httpOnly device token** (stored SHA-256 hashed in PostgreSQL).
  - Blocked attempts (IP denial, missing/pending/revoked device, attempted `/export` paths) are logged to `BlockedAttemptLog` + `AuditLog` and show a clear `/blocked` page.
  - Fails closed if policy verification cannot reach PostgreSQL.
- **Cryptography & Zero Raw PII Exposure**
  - Student phone numbers and emails are encrypted at rest with **AES-256-GCM** (`v1:<iv>:<authTag>:<ciphertext>`).
  - Strict `STUDENT_SAFE_SELECT` projection prevents encrypted or raw columns from **ever** leaving the server.
  - **HMAC-SHA256 Blind Indexes** enable duplicate detection and exact phone/email lookup **without decrypting a single row**.
  - Free-text notes and messages pass through an automated **PII scrubber**.
- **One Masked Gateway for All 7 Channels**
  - Calls, WhatsApp, SMS, Email, Web Chat, Video, and Walk-ins unify on one student timeline.
  - Outbound calls/messages decrypt strictly inside server memory, dispatch through pluggable adapters (`mock` by default; Exotel / Meta WhatsApp / MSG91 / SES ready), and return only masked targets.
  - Includes a one-click **"Simulate Inbound"** button on every student profile for live judge demos!
- **Tamper-Evident Append-Only Audit Chain**
  - Serialized with `pg_advisory_xact_lock` so concurrent writes never fork the chain.
  - Each `AuditLog` row commits to the previous row's SHA-256 digest (`prevHash` → `rowHash`).
  - Admin Console includes a live **"Verify Hash Chain Now"** tool (`GET /api/admin/audit/verify`).
  - `prisma/audit_triggers.sql` adds PostgreSQL triggers blocking `UPDATE` and `DELETE` at the engine level.
- **Anti-Exfiltration UX**
  - Dynamic full-viewport diagonal watermark (counsellor name, role, device label, live IST clock).
  - Copy, cut, context-menu, `Ctrl/Cmd+P`, `Ctrl/Cmd+S`, and `PrintScreen` deterrence logged as `DLP_ATTEMPT` events.
  - `@media print` hides page content.
  - Pagination hard-capped at **25**; **0** export/download endpoints anywhere.
  - Per-user minute & hour view-rate caps auto-flag anomalies in `RateLimitEvent`.
- **DPDP Act 2027 Readiness**
  - Public intake form (`/intake`) captures explicit consent + purpose limitation + retention expiry date.
  - One-click **Opt-Out** halts outbound gateway messaging; **Right-to-Erasure** workflow supports Admin **crypto-shredding**.
- **Smart Lead Allocation & Role-Based Views**
  - Capacity-weighted, specialization-aware round-robin allocation.
  - Dedicated workflows for **Counsellor** (`My Desk`), **Team Lead** (`Pipeline`, reassignment, SLA), **Manager** (`Analytics` with Recharts funnel & channel attribution), and **Admin** (`Security Console`, `Device Trust`).

---

## Hackathon Deliverable Documents

- **One-Page Security & DPDP Note:** [`docs/SECURITY.md`](docs/SECURITY.md)
- **Cost-per-User Sheet (₹/counsellor/month):** [`docs/COST_SHEET.md`](docs/COST_SHEET.md)
- **3-Minute Live Demo Script:** [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example` and generate real secrets:**
   ```bash
   cp .env.example .env
   node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('BLIND_INDEX_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(48).toString('base64url'))"
   ```
   Set `DATABASE_URL` to your PostgreSQL instance (local Postgres, Neon, Supabase, or Vercel Postgres).

3. **Push schema, install append-only triggers, and seed 200 synthetic students:**
   ```bash
   npx prisma db push
   psql "$DATABASE_URL" -f prisma/audit_triggers.sql   # Optional but recommended for prod
   npm run db:seed
   ```

4. **Run the security self-test and start the dev server:**
   ```bash
   npm run db:verify
   npm run dev
   ```

5. **Device Registration Bootstrap (first browser):**
   - Open `http://localhost:3000/register-device` → submit workstation label & email.
   - Open `http://localhost:3000/login` → sign in as **Admin** (`admin@educrm.in` / password from `DEMO_ADMIN_PASSWORD` or `Admin@EduCRM2026!`) → approve your device on `/admin/devices`.
   - Return to `/register-device` and click **"Claim Device Token & Sign In"**. Your browser now holds the httpOnly SHA-256-hashed device cookie!

### Seeded Accounts

| Role | Email | Default Seed Password (override via env) |
| :--- | :--- | :--- |
| **Admin** | `admin@educrm.in` | `Admin@EduCRM2026!` (`DEMO_ADMIN_PASSWORD`) |
| **Manager** | `ananya.iyer@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |
| **Team Lead** | `rohan.mehta@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |
| **Counsellor** | `priya.nair@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |
| **Counsellor** | `arjun.kulkarni@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |
| **Counsellor** | `kavya.reddy@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |
| **Counsellor** | `siddharth.joshi@educrm.in` | `Staff@EduCRM2026!` (`DEMO_STAFF_PASSWORD`) |

---

## Deploying to Vercel

1. Provision a PostgreSQL database (Neon, Supabase, or Vercel Postgres) and grab `DATABASE_URL`.
2. Import this repo into Vercel.
3. Add all variables from `.env.example` in **Project Settings → Environment Variables** (`COOKIE_SECURE="true"`, leave `BOOTSTRAP_OFFICE_IPS=""` in production after adding your office public IP to the allowlist!).
4. Build command is already configured (`prisma generate && next build`).
5. After first deploy, run `npx prisma db push && npm run db:seed` against the production DB (and apply `prisma/audit_triggers.sql`).
6. Open `/admin/security` from your office network IP (or seed it first in `OfficeIpAllowlist`) to manage IPs, approve workstations, and verify the SHA-256 audit chain.
