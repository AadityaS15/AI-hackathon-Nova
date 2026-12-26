# EduCRM: Security and DPDP Note
 
**Law:** Digital Personal Data Protection Act, 2023, and DPDP Rules, 2025. The main obligations, including security safeguards, apply from 13 May 2027. This note describes design intent, not certified compliance.
 
**About the demo:** network and device inputs are simulated so reviewers can use the app. The same gate logic decides allow or block. Channel providers are mocked. Data is synthetic.
 
## Threats and controls
 
| Threat | Control |
|---|---|
| Access from outside the office | Office IP allowlist checked on the server; blocked attempts are logged |
| Personal laptop or phone | Admin-approved device token in an httpOnly cookie, stored only as a hash |
| Counsellors copying numbers | Phone and email are masked before reaching the browser; calls and messages go through a server-side gateway |
| Database leak | Phone and email encrypted with AES-256-GCM; HMAC blind index for search and de-duplication |
| Bulk export | No export feature; guessed export paths return 403; lists are paginated; view-rate caps |
| Seeing other people's students | Role checks on the server; a counsellor gets 403 for another counsellor's student |
| Password guessing | scrypt password hashing; account locks after 5 failures; 15-minute idle timeout |
| Edited or deleted logs | SHA-256 hash chain with a verifier; database triggers reject update and delete |
| Screenshots and printing | Watermark with the viewer's identity; copy and print deterrents |
 
**Tested on the live deployment:** simulated gate states, four role logins, cross-counsellor denial, no raw phone or email in the responses checked, export 403, account lockout, audit chain verification.
 
## DPDP mapping
- Consent (s.6): consent and purpose recorded with the student; an opt-out status is provided.
- Erasure (s.12): an administrator action overwrites encrypted contacts and search indexes. It is disabled in the public demo.
- Retention (s.8(7)): each record carries a retention expiry date.
- Security safeguards (s.8(5)): the controls above.
 
## Limits
- A camera pointed at the screen cannot be stopped. Copy and print blocking can be bypassed.
- IP allowlisting is weak alone. Production should add a VPN or zero-trust layer.
- A database owner can remove triggers. Production should restrict database roles and store chain head hashes elsewhere.
- The demo database is hosted in Singapore. A university should confirm its data residency requirements.
- Live provider webhooks need signature verification before use.
 