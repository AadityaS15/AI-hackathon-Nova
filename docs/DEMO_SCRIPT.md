# EduCRM — 3-Minute Live Demo Script

**Live URL:** https://educrm-one.vercel.app  
**Security Lab (no login):** https://educrm-one.vercel.app/security-lab  
**Public Web Chat:** https://educrm-one.vercel.app/chat  
**Total Time:** 3:00

> **Note:** In the hosted demo (`DEMO_MODE=true`), network and device inputs are simulated via a signed `httpOnly` cookie defaulting to *Office · Registered*, so reviewers can sign in right away. Channel providers (calls, WhatsApp, SMS, email) are mocked (`OMNICHANNEL_MODE="mock"`).

---

### [0:00 – 0:25] The Hook
- *"India enrolled 4.5 crore students in higher education (AISHE 2023–24). Today, counsellors copy phone numbers to personal phones and export spreadsheets, and the DPDP Act 2023 takes effect on 13 May 2027 with penalties up to ₹250 crore. **EduCRM** keeps student data inside registered office devices, masks every contact, and brings all 7 channels onto one timeline — at roughly **₹55/seat/month** in platform infrastructure at 100 seats."*

### [0:25 – 0:55] Prove the Zero-Egress Gate (`/security-lab`)
- Open **`/security-lab`** (no login required). Point out the banner: *Simulated Input · Real Logic*.
- Switch the segmented control to **Office · Unregistered** → **BLOCK (`DEVICE_MISSING`)**, and show the live `AuditLog` row committed (`seq`, `prevHash`, `rowHash`).
- Switch to **Outside Office** → **BLOCK (`IP_NOT_ALLOWED`)**.
- Click **Request `/api/students/export`** → **HTTP 403**, logged in `BlockedAttemptLog`.
- Click **Simulate Tampering** → mutates an in-memory copy of the real chain (DB untouched) and flags the exact first broken row.
- Switch back to **Office · Registered** → **ALLOW**.

### [0:55 – 1:30] Counsellor Workspace & Masked Contacts
- Go to `/login` (demo logins are visible because `DEMO_MODE=true`). Sign in as **Counsellor** (`priya.nair@educrm.in` / `Staff@EduCRM2026!`).
- Note the persistent security strip (`Demo mode: network and device simulated`) and the live diagonal watermark.
- Open `/students`: capped at **25 rows/page**, no export button, masked phone & email only.
- Open a student profile:
  - Click a **masked phone chip** → opens Call / WhatsApp / SMS gateway actions (never reveals the raw number).
  - Click a **1-click Quick Call Outcome** → logged via the mocked masked gateway onto the unified timeline.
  - Show all 7 channels (Calls, WhatsApp, SMS, Email, Web Chat, Video, Walk-in) filtered on one timeline, plus the right rail (next action, follow-ups, quick note, DPDP Act 2023 consent).

### [1:30 – 2:10] Live Public Web Chat → Timeline
- Open **`/chat`** in a separate tab, send a message with a fresh name/phone/email, and show it appearing live on the student timeline.
- Mention the security fix: re-entering an existing phone/email from another incognito window never leaks the student's name, reference code, or prior messages.

### [2:10 – 2:40] Role-Based Views & Audit Chain
- Sign in as **Manager** (`ananya.iyer@educrm.in`) → `/analytics` (KPI row, funnel, 7-channel mix, counsellor workload table).
- Sign in as **Admin** (`admin@educrm.in` / `Admin@EduCRM2026!`) → `/admin/security` (blocked attempts, rate-limit flags, live **Verify Hash Chain Now**).

### [2:40 – 3:00] Cost & Close
- Reference `docs/COST_SHEET.md`: **₹55/counsellor/month** at 100 seats (platform infra; Vercel Pro + Neon Launch; channel usage billed separately).
- *"Zero raw PII egress. All 7 channels in one timeline. Verified by automated live smoke tests. Ready for Q&A!"*
