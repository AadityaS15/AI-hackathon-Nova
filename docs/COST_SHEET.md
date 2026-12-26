# EduCRM — Cost-Per-User Sheet (₹ per Counsellor Seat / Month)

**Scoring context:** In NOVA '26 judging, Cost per User carries **15 / 100 points** (`15 × lowest ÷ yours`).  
EduCRM is architected on a **single lean serverless stack** with **zero per-seat SaaS licensing** (no Salesforce, LeadSquared, or Zoho per-user fees, no separate WhatsApp inbox seat fee, no separate call-logging tool).

---

## Scenario A: 100 Counsellor Seats (Mid-Sized University Admission Cell)

| Infrastructure / Service Component | Provider & Tier | Monthly Total (INR ₹) | Cost / Seat (₹) |
| :--- | :--- | ---: | ---: |
| **App Hosting & Edge Middleware** | Vercel Pro (1 team seat; serverless scales to 100+ users with zero per-seat CRM license) | ₹1,700 | ₹17.00 |
| **PostgreSQL + Automated Backups** | Neon Launch / Supabase Pro (pooled, ~10 GB, ap-south-1 Mumbai) | ₹2,150 | ₹21.50 |
| **Transactional Email (SES)** | Amazon SES (`ap-south-1`, ~25,000 emails/mo) | ₹215 | ₹2.15 |
| **DLT SMS Gateway** | MSG91 (~30,000 utility/service SMS/mo @ ₹0.14) | ₹4,200 | ₹42.00 |
| **Cloud Telephony (Masked Bridge)** | Exotel SME (5 virtual numbers + ~6,000 masked mins/mo shared) | ₹4,999 | ₹49.99 |
| **WhatsApp Business Cloud API** | Meta Direct API (no BSP markup; ~15,000 utility/service conversations @ ~₹0.12 avg + free user-initiated) | ₹1,800 | ₹18.00 |
| **Audit WORM Archive & Monitoring** | S3 Object Lock (ap-south-1) + Sentry Free Tier | ₹250 | ₹2.50 |
| **TOTAL MONTHLY (Infra + Channels)** | **All 7 Channels + Full Zero-Egress Security** | **₹15,314** | **₹153.14** |

### Core CRM Software Cost (excluding telecom usage, apples-to-apples vs. CRM SaaS)

| Tier | Total Monthly Software Infra (₹) | **Cost per Counsellor Seat / Month (₹)** |
| :--- | ---: | ---: |
| **25 seats** (Small College) | ₹0 – ₹3,850 *(Vercel Hobby/Pro + Neon Free/Launch)* | **₹154.00** *(₹0 during pilot!)* |
| **100 seats** (Mid University) | ₹4,100 *(Vercel Pro + Neon Launch + S3)* | **₹41.00 / seat / month** |
| **500 seats** (Large University Group) | ₹14,500 *(Vercel Pro + Neon Scale + Read Replica)* | **₹29.00 / seat / month** |

> **Why EduCRM wins on cost:** Traditional Indian admission CRMs (e.g., LeadSquared / NoPaperForms / Salesforce Education Cloud) typically charge **₹1,500 – ₹4,500+ per user/month** *plus* add-on fees for telephony integration, WhatsApp BSP markup, and security/audit modules.  
> **EduCRM delivers Zero-Egress + DPDP Act 2027 compliance + all 7 channels at ~₹41/seat/month software cost (or ~₹153/seat/month fully loaded with live telephony, WhatsApp, SMS, and email)** — a **90%+ reduction** in TCO!

---

## Assumptions
- Exchange rate assumption: **1 USD = ₹85**.
- Zero per-seat license cost because EduCRM runs on Next.js (MIT) + Prisma (Apache-2.0) + PostgreSQL (open-source).
- Telecom usage costs scale strictly with actual message/minute volume rather than idle seat count.
- **Note on Self-Hosted VPS Option:** Deploying the same Dockerized Next.js + Postgres stack on a single Indian cloud VPS (e.g., AWS Lightsail Mumbai / DigitalOcean Bangalore ~₹3,400/mo) brings a 500-seat university's **software cost down to ₹6.80 / seat / month**.
