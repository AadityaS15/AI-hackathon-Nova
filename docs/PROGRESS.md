# EduCRM — Progress Log

## Live URL
- **Production:** https://educrm-one.vercel.app

## Completed
- [x] Stage 1 (Deploy): Vercel CLI linked (`educrm2/educrm`), production env vars set (Neon pooled `DATABASE_URL` with `pgbouncer=true&connect_timeout=15`, `DIRECT_URL`, `DEMO_MODE=true`, `COOKIE_SECURE=true`), deployed to https://educrm-one.vercel.app
- [x] Neon Postgres provisioned, schema pushed, `audit_triggers.sql` applied, 200 synthetic students seeded
- [x] Stage 2 (Live Smoke Test): All 8 live checks passed in `scripts/smoke-live.ts` against https://educrm-one.vercel.app

## Next Step
- Stage 3: Redesign UI (presentation only — warm off-white `#FAFAF7`, deep teal `#0F766E`, dark theme toggle, Inter/JetBrains Mono via self-hosted/system fallback, shell + student workspace + manager dashboard + `/security-lab` + login), build, redeploy, and rerun `scripts/smoke-live.ts`.
