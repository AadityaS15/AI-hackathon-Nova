# EduCRM — Zero-Egress, DPDP-Ready Omnichannel Admission CRM

Built for **TAWG Creatology's problem statement at the NOVA '26 AI Hackathon, IIM Bangalore**.

- **Live Demo (DEMO_MODE=true):** https://educrm-one.vercel.app
- **Public Security Lab (no login):** https://educrm-one.vercel.app/security-lab
- **Public Web Chat (creates/matches lead live):** https://educrm-one.vercel.app/chat
- **Public DPDP Intake Form:** https://educrm-one.vercel.app/intake

---

## Architecture

```mermaid
flowchart TD
    Ext["External / Home IP<br/>or Unapproved Device"] -->|"Blocked & Logged"| MW["Next.js Middleware<br/>(Edge Runtime)"]
    Office["Registered Office Device<br/>(Office IP + httpOnly Cookie)"] --> MW
    Public["Prospective Student"] --> Chat["Public Web Chat (/chat)<br/>& Intake Form (/intake)"]

    MW -->|"HMAC-signed check"| Gate["/api/internal/gate<br/>(IP Allowlist + Hashed Device Token)"]
    Gate -->|"Deny"| Blocked["/blocked Screen +<br/>BlockedAttemptLog + AuditLog"]
    Gate -->|"Allow"| App["EduCRM App Router<br/>(Counsellor / Team Lead / Manager / Admin)"]

    Chat --> Blind["AES-256-GCM Encrypt +<br/>HMAC-SHA256 Blind Index<br/>(Duplicate Check + Smart Allocation)"]
    Blind --> DB[("Neon PostgreSQL<br/>(ap-southeast-1)")]

    App --> API["REST APIs (Vercel sin1)<br/>(Max 25/page · Rate Caps · Zero Export)"]
    API -->|"Masked Fields Only"| Browser["Watermarked Browser UI<br/>(Warm #FAFAF7 / #0F766E + Dark Mode)"]
    API --> GW["Unified Omnichannel Gateway<br/>(Mocked Providers; In-Memory Decrypt)"]
    API --> Audit["Append-Only AuditLog<br/>(SHA-256 Chain + PG Triggers)"]
    Audit --> DB
    API --> DB
```

---

## What Is Verified (By Automated Tests)

Every claim below was verified against the deployed production URL (`https://educrm-one.vercel.app`) using `scripts/smoke-live.ts` and `npm run test:pii`:

- **Network & Device Gate:** `/security-lab` loads without login (`200`). Switching the signed simulation cookie (`DEMO_MODE=true`) drives the real gate:
  - `office_registered` → **ALLOW** (passes gate to session auth, `401` without login).
  - `office_unregistered` → **BLOCK** (`403`).
  - `outside_office` → **BLOCK** (`403`).
- **Role-Based Auth & Isolation:** All 4 roles (`ADMIN`, `MANAGER`, `TEAM_LEAD`, `COUNSELLOR`) sign in (`200`). A `COUNSELLOR` receives `403` when requesting another counsellor's student record.
- **Zero Raw PII Egress:** Static audit of all 28 route handlers + live scan across all 4 roles using decrypted values from the seeded database confirmed **0 raw phone numbers or emails** in any response.
- **Zero Export:** `GET /api/students/export` returns **403** and logs to `BlockedAttemptLog`.
- **Live Web Chat → Timeline:** Submitting a message on `/chat` creates/matches a student record via blind index and appears on the unified student timeline (free-text 10–13 digit numbers are scrubbed automatically by `scrubPII`).
- **Account Lockout & Idle Timeout:** 5 consecutive bad passwords lock an account (`423 Locked` for 15 minutes; verified even against the right password while locked). Idle sessions expire after 15 minutes in `getAuthContext()`.
- **Tamper-Evident Audit Chain:** `audit_log_no_update` and `audit_log_no_delete` PostgreSQL triggers are installed on `"AuditLog"` in Neon; `GET /api/admin/audit/verify` returns `valid: true`.
- **Performance (Co-located `sin1` ↔ Neon `ap-southeast-1`):** Moving Vercel serverless functions to `sin1` in `vercel.json` reduced warm latency from **7.8–10.4s** down to **0.41–0.49s**:
  - `POST /api/auth/login`: `9.45–10.38s` → **`0.43s` warm** (`1.60s` cold)
  - `GET /students`: `7.81–10.27s` → **`0.41s` warm** (`0.73s` first hit)
  - `GET /security-lab`: `0.34–0.38s` → **`0.49–0.56s`**

> **Note on Channel Providers & DEMO_MODE:** Outbound omnichannel providers (Exotel, Meta WhatsApp Cloud API, MSG91, Amazon SES) are **mocked** (`OMNICHANNEL_MODE="mock"`) — no live calls, SMS, or emails are dispatched. When `DEMO_MODE="true"`, the gate reads simulated network/device state from a signed `httpOnly` cookie (defaulting to `office_registered` so reviewers can explore the full app). Disable `DEMO_MODE` in real production deployments.

---

## Demo Logins (visible on `/login` only when `DEMO_MODE=true`)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@educrm.in` | `Admin@EduCRM2026!` |
| **Manager** | `ananya.iyer@educrm.in` | `Staff@EduCRM2026!` |
| **Team Lead** | `rohan.mehta@educrm.in` | `Staff@EduCRM2026!` |
| **Counsellor** | `priya.nair@educrm.in` | `Staff@EduCRM2026!` |
| **Counsellor** | `arjun.kulkarni@educrm.in` | `Staff@EduCRM2026!` |
| **Counsellor** | `kavya.reddy@educrm.in` | `Staff@EduCRM2026!` |
| **Counsellor** | `siddharth.joshi@educrm.in` | `Staff@EduCRM2026!` |

---

## Deliverables & Docs

- **Progress Log:** [`docs/PROGRESS.md`](docs/PROGRESS.md)
- **One-Page Security & DPDP Note:** [`docs/SECURITY.md`](docs/SECURITY.md)
- **Cost-per-User Sheet (₹/seat/month):** [`docs/COST_SHEET.md`](docs/COST_SHEET.md)
- **3-Minute Live Demo Script:** [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)

---

## Local Development

```bash
npm install
cp .env.example .env   # Fill DATABASE_URL, DIRECT_URL, ENCRYPTION_KEY, BLIND_INDEX_KEY, SESSION_SECRET
npx prisma db push
npx tsx scripts/apply-audit-triggers.ts
npm run db:seed
npm run db:verify
npm run dev
```

Run tests against live production:
```bash
npx tsx scripts/smoke-live.ts https://educrm-one.vercel.app
npm run test:pii
```
