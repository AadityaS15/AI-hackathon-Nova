# EduCRM — 3-Minute Live Demo Script

**Target:** NOVA '26 AI Hackathon Finale (IIM Bangalore · TAWG Creatology)  
**Total Time:** 3:00 (tight, high-signal, proof-first!)

---

### [0:00 – 0:25] The Hook & Problem
- *"India enrolled 4.5 crore students last year, and every admission starts with a counsellor. Today, phone numbers leave on personal phones, spreadsheets get exported, and the DPDP Act brings ₹250 crore penalties in May 2027. Meet **EduCRM**: zero data leaves the office, and all 7 channels hit one masked timeline — for ₹41/seat/month in software cost."*

### [0:25 – 0:55] Prove "No Data Leaves the Office" (Live!)
- **Show blocked outside IP / unapproved device:** Open an incognito window (no device cookie) hitting `/students` → **instant `/blocked` screen** with reference ID.
- Point out: *"Not just hidden UI — Next.js middleware verifies BOTH the admin-editable office IP allowlist AND a SHA-256-hashed httpOnly device token in Postgres. Fail-closed."*
- Hit `/api/students/export` → **hard 403 Zero-Egress block**, logged to the audit chain!

### [0:55 – 1:25] Approved Office Workstation + Masked Contacts
- Switch to the **approved Counsellor browser** (`priya.nair@educrm.in`).
- Open `/students`: highlight **25-row max pagination**, blind-index search, and `Export Disabled` badge.
- Point out the **live diagonal watermark** (name + role + device + IST clock).
- Try copying text or pressing `Ctrl+P` → toast warns it's blocked AND logs `DLP_ATTEMPT`!
- Open DevTools **Network tab** on a student record → prove **only `phoneMasked` and `emailMasked` arrive**. Zero ciphertext, zero raw phone, zero raw email ever leave the server.

### [1:25 – 2:10] "One CRM for Every Channel" — The Star Moment
- Open the top student profile (`/students/[id]`): show **all 7 channels** (Calls, WhatsApp, SMS, Email, Web Chat, Video, Walk-in) on **one unified timeline**.
- Click **WhatsApp** in the composer → hit **Send**. Explain: *"The server decrypts AES-256-GCM strictly inside server memory, dispatches to the gateway adapter, discards plaintext, and logs the masked target."*
- Click **Simulate Inbound** → instant incoming student reply lands on the same timeline!
- Show the **DPDP Act 2027 card** (consent ledger, Opt-Out toggle, Right-to-Erasure).

### [2:10 – 2:40] Role-Based Views & Tamper-Evident Audit Chain
- Briefly flash **Pipeline** (`/pipeline`) one-click stage move & **Manager Analytics** (`/analytics` funnel + channel attribution + counsellor leaderboard).
- Open **Admin Security Console** (`/admin/security`):
  - Show the live **Office IP Allowlist** & **Blocked Attempt Log** (including the incognito + `/export` hits we just triggered 90 seconds ago!).
  - Show **Rate-Limit Anomaly Flag**.
  - Click **"Verify Hash Chain Now"** → **green SHA-256 chain integrity verified**!

### [2:40 – 3:00] Cost & Close
- Flash `docs/COST_SHEET.md`: **₹41/seat/month software infra** (₹153/seat fully loaded with Exotel, Meta WhatsApp, MSG91 & SES) — **90%+ cheaper** than legacy CRMs.
- *"Zero egress. Seven channels. DPDP 2027 ready. Deployed on Vercel with 200 seeded students. Thank you — ready for Q&A!"*
