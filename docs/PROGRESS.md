# EduCRM — Progress Log

## Live URL
- **Production:** https://educrm-one.vercel.app
- **Public Security Lab:** https://educrm-one.vercel.app/security-lab
- **Public Web Chat:** https://educrm-one.vercel.app/chat

## Completed Stages
- [x] **Stage 1 (Deploy):** Vercel CLI linked (`educrm2/educrm`), production env vars set (Neon pooled `DATABASE_URL` with `pgbouncer=true&connect_timeout=15`, `DIRECT_URL`, `DEMO_MODE=true`, `COOKIE_SECURE=true`), Neon schema pushed, `audit_triggers.sql` applied, 200 synthetic students seeded.
- [x] **Stage 2 (Live Smoke Test):** All 8 checks in `scripts/smoke-live.ts` passed against https://educrm-one.vercel.app.
- [x] **Stage 3 (UI Redesign):** Presentation-only redesign (`#FAFAF7` warm off-white, `#0F766E` deep teal accent, dark theme toggle, 1px hairline borders, radius 8px, collapsible sidebar, persistent security strip, student stage stepper + masked contact action chips + 1-click call outcomes, analytics KPI/funnel/channel/counsellor table, `/security-lab` segmented control + large ALLOW/BLOCK banner, login & nav). `npm run build` passed, redeployed, and smoke test re-passed (8/8).
- [x] **Performance Optimization (`vercel.json`):** Co-located Vercel functions (`sin1`) with Neon Postgres (`ap-southeast-1`). Warm latency dropped from **7.8–10.4s** → **0.41–0.49s** (`login` 0.43s warm, `students` 0.41s warm). Zero security checks or audit logs weakened.
- [x] **Stage 4 (Docs & Final Verification):** Updated `README.md` with verified claims only, explicit note that channel providers are mocked, live URL, `/security-lab`, demo logins, and latency benchmarks.

## Notes
- Connect GitHub repository to Vercel (`vercel git connect`) if you want automatic push-to-deploy (note: Hobby team requires commits by the Vercel team owner).
