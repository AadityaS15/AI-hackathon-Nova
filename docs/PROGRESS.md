# EduCRM — Progress Log

## Live URL
- **Production:** https://educrm-one.vercel.app

## Completed
- [x] Stage 1 (Deploy): Vercel CLI linked (`educrm2/educrm`), production env vars set (Neon pooled `DATABASE_URL` with `pgbouncer=true&connect_timeout=15`, `DIRECT_URL`, `DEMO_MODE=true`, `COOKIE_SECURE=true`), deployed to https://educrm-one.vercel.app
- [x] Neon Postgres provisioned, schema pushed, `audit_triggers.sql` applied, 200 synthetic students seeded

## Next Step
- Stage 2: Run `scripts/smoke-live.ts https://educrm-one.vercel.app` and verify all live security & functional checks pass.
