# EduCRM — Progress Log

## Completed
- [x] Next.js 15 App Router project with Prisma + PostgreSQL (`prisma/schema.prisma`)
- [x] Roles: `COUNSELLOR`, `TEAM_LEAD`, `MANAGER`, `ADMIN`
- [x] Credentials auth with `scrypt` hashed passwords & `httpOnly` hashed sessions
- [x] **5-attempt account lockout** (15-min lock, logged to `AuditLog`) + **15-min idle session timeout**
- [x] Zero-egress middleware gate (`src/middleware.ts` → HMAC-signed `/api/internal/gate`) enforcing admin-editable office IP/CIDR allowlist + approved `httpOnly` hashed device token; fail-closed; blocked attempts logged & shown on `/blocked`
- [x] `AES-256-GCM` encryption at rest for phone & email + `HMAC-SHA256` blind indexes + strict masked-only `STUDENT_SAFE_SELECT` projection + PII scrubber
- [x] Zero export/CSV/download endpoints anywhere (middleware actively blocks guessed export paths with 403 & logs `EXPORT_ATTEMPT`)
- [x] Pagination capped at 25 rows/page + per-user minute/hour view-rate caps with anomaly flags
- [x] Live dynamic watermark overlay + copy/cut/context-menu/`Ctrl+P`/`Ctrl+S`/`PrintScreen` deterrence logged as `DLP_ATTEMPT`
- [x] Append-only SHA-256 hash-chained `AuditLog` (`pg_advisory_xact_lock`, live verifier, optional PG triggers in `prisma/audit_triggers.sql`)
- [x] Unified masked omnichannel gateway (Calls, WhatsApp, SMS, Email, Web Chat, Video, Walk-in) + inbound simulator
- [x] **Public Web Chat** (`/chat` + `/api/chat`) creating/matching leads via blind index & landing live on the CRM timeline
- [x] Public DPDP intake form (`/intake`), pipeline board (`/pipeline`), analytics (`/analytics`), Security Console (`/admin/security`), Device Trust (`/admin/devices`)
- [x] **`DEMO_MODE` env flag**: signed simulation cookie feeding the real gate (default: `office_registered`), public **`/security-lab`** (3-state gate switcher, in-memory tamper simulation, real export 403 test, explicit simulation notice), demo logins shown on `/login` **only when `DEMO_MODE=true`**
- [x] Automated tests: `npm run db:verify` + **`npm run test:pii`** (`scripts/test-no-pii-leak.ts` static + live multi-role raw PII leak check)
- [x] Seed script with 200 synthetic Indian students (`prisma/seed.ts`)
- [x] Hackathon deliverables: `README.md` (with Mermaid diagram), `docs/SECURITY.md`, `docs/COST_SHEET.md`, `docs/DEMO_SCRIPT.md`, `.env.example`

## Deployment Checklist (Vercel + Postgres)
- [ ] Provision Postgres (Neon / Supabase / Vercel Postgres) and set `DATABASE_URL`
- [ ] Set `ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `SESSION_SECRET`, `COOKIE_SECURE="true"`, and `DEMO_MODE="true"` (for hackathon preview) in Vercel Environment Variables
- [ ] Run `npx prisma db push && npm run db:seed` against the deployed database
- [ ] Optionally run `psql "$DATABASE_URL" -f prisma/audit_triggers.sql`
- [ ] Link repo in Vercel Dashboard (GitHub `AadityaS15/AI-hackathon-Nova` → Deploy)
