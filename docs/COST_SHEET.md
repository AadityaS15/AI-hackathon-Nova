# EduCRM: Cost per Counsellor Seat
 
**At 100 seats: about ₹55 per counsellor per month** for platform infrastructure.
Channel usage fees are billed by volume and shown separately. These are estimates from list prices, not invoices.
 
## Platform cost per month
 
| | 25 seats | 100 seats | 500 seats |
|---|---:|---:|---:|
| Vercel Pro (hosting) | ₹1,900 | ₹1,900 | ₹6,650 |
| Neon Launch (Postgres) | ₹1,690 | ₹3,569 | ₹8,421 |
| **Total** | **₹3,590** | **₹5,469** | **₹15,071** |
| **Per seat** | **₹144** | **₹55** | **₹30** |
 
## Assumptions
- US$1 = ₹95. Taxes excluded.
- Vercel Pro: $20 per month, one deploying seat and $20 usage credit. Counsellors are app users, not Vercel seats. At 25 and 100 seats usage is assumed to stay within the credit; at 500 seats $50 extra is allowed.
- Neon: $0.106 per CU-hour, $0.35 per GB-month, $0.20 per GB-month history.
- Database runs 12 h a day, 26 days a month, at 0.5 / 1 / 2 CU.
- Storage 3 / 10 / 50 GB, history 1 / 5 / 25 GB.
- Compute, storage and traffic sizes are planning assumptions, not load-tested.
- No per-seat CRM licence: the application is our own code.
 
## Channel usage (pass-through, channels are mocked in this build)
 
| Channel | Rate used | Per 1,000 |
|---|---|---:|
| WhatsApp utility message | ₹0.115 | ₹115 |
| WhatsApp marketing message | ₹0.8631 | ₹863 |
| SMS | about ₹0.20 (published slabs vary with volume) | ₹200 |
| Email (Amazon SES) | $0.10 per 1,000 (AWS SES list price, ap-south-1) | ₹10 |
| Voice calls | Provider quote required | n/a |
| Video | Not priced | n/a |
| Web chat, walk-in | No provider fee | ₹0 |
 
## Sources (checked 26 December 2026)
- https://vercel.com/docs/accounts/plans/pro
- https://neon.com/docs/introduction/plans
- https://blueticks.co/blog/whatsapp-business-api-pricing-india-2026 (third-party summary of Meta's rate card)
- https://getpulsesignal.com/pricing/msg91 (third-party summary of MSG91 pricing)
 