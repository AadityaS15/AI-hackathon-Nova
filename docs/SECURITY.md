# EduCRM — One-Page Security & DPDP Act 2027 Compliance Note

**Prepared for:** NOVA '26 AI Hackathon (IIM Bangalore) · TAWG Creatology  
**Regulatory Target:** India's Digital Personal Data Protection (DPDP) Act, 2023 (enforceable **13 May 2027**, penalties up to **₹250 crore** per breach of reasonable security safeguards)

---

## 1. Threat Model

University admission cells face four high-impact insider & egress threats:
1. **Personal-phone leakage:** Counsellors copy raw phone numbers to personal WhatsApp/SIMs and take leads when leaving.
2. **Bulk list exfiltration:** Exporting CSV/Excel dumps of 10,000+ applicants.
3. **Remote/off-premise access:** Logging in from home Wi-Fi or personal laptops outside supervision.
4. **Repudiation & tampered logs:** Unaudited access or deleted database rows after a leak.

## 2. Layered Defense-in-Depth Controls

| Control Layer | Implementation | Guarantee |
| :--- | :--- | :--- |
| **Network Binding** | Edge middleware (`src/middleware.ts`) + HMAC-signed `/api/internal/gate` + DB-backed `OfficeIpAllowlist` (IPv4/IPv6 CIDR) | Blocks every request outside approved office IPs; fails closed; logs to `BlockedAttemptLog`. |
| **Device Binding** | Admin-approved workstation registration (`/register-device` → `/admin/devices`) issuing `httpOnly`, `SameSite=Lax`, `Secure` cookie; only SHA-256 hash stored server-side | Personal browsers on office Wi-Fi are blocked. Revocation kills active sessions immediately. |
| **Encryption at Rest** | **AES-256-GCM** with unique random 12-byte IV & 16-byte authentication tag per field (`src/lib/crypto.ts`), key from `ENCRYPTION_KEY` env var | Raw phones/emails never sit in plaintext in Postgres, backups, or exports. Tampered ciphertext fails decryption. |
| **Blind-Index Search** | Separate **HMAC-SHA256** key (`BLIND_INDEX_KEY` or HKDF subkey) hashes normalized phone & email | Enables duplicate detection and exact search **without decrypting any row**. |
| **Zero Raw PII Egress** | Strict `STUDENT_SAFE_SELECT` excludes encrypted fields and hashes; `import "server-only"` blocks bundling into client JS; masked display only (`+91 ••••• •3210`) | Raw phone numbers and emails **never reach the browser DOM, network tab, or logs**. |
| **Masked Omnichannel Gateway** | Server-side `/api/gateway/send` decrypts contact strictly inside server memory to call Exotel/Meta/MSG91/SES adapter; plaintext discarded immediately | Counsellors call/WhatsApp/SMS/email/video students without seeing the destination address. |
| **No Bulk Export + Rate Caps** | Zero export/CSV/download endpoints; middleware hard-blocks guessed `/export` paths; list APIs capped at **25 rows/page**; minute/hour view-rate caps flag `RateLimitEvent` | Prevents bulk harvesting even from an authorised desk. |
| **Visual DLP & Watermarking** | Dynamic diagonal watermark (name, role, device, live IST timestamp); copy/cut/context-menu/`Ctrl+P`/`Ctrl+S`/`PrintScreen` deterrence logged as `DLP_ATTEMPT`; `@media print` hides page | Deters screen photos and attributes any leaked screenshot directly to the staff member & timestamp. |
| **Tamper-Evident Audit Log** | Append-only `AuditLog` serialized via `pg_advisory_xact_lock`; SHA-256 chain (`prevHash → rowHash`); live verifier (`/api/admin/audit/verify`); Postgres trigger (`prisma/audit_triggers.sql`) | Every view, login, block, send, and config change is immutable and cryptographically verifiable. |
| **Password & Session Hygiene** | `crypto.scryptSync` (random 16-byte salt, `timingSafeEqual`); opaque 288-bit session token stored SHA-256 hashed in `Session` table; CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `no-store` headers | Eliminates plaintext passwords, XSS token theft, clickjacking, and browser caching of student views. |

## 3. DPDP Act 2027 Mapping

- **Notice & Explicit Consent (§5–§6):** Captured at `/intake` with timestamp, channel, and purpose limitation (`Admission counselling & application updates`).
- **Right to Withdraw Consent (§6(4)):** One-click `OPTED_OUT` status immediately blocks outbound gateway messaging.
- **Right to Erasure (§12):** Staff can flag `ERASURE_REQUESTED`; Administrators execute **crypto-shredding** (`POST /api/students/[id]/erasure`), overwriting encrypted PII and blind indexes while preserving anonymized audit integrity.
- **Data Retention (§8(7)):** Every student record carries a `retentionExpiresAt` countdown (default 24 months).
- **Reasonable Security Safeguards (§8(5)):** Encrypted storage, zero-egress architecture, device binding, and immutable audit trail minimize breach likelihood and blast radius.

## 4. Residual Risks & Production Hardening Checklist

- **Analog hole (camera pointed at screen):** Cannot be eliminated in software; mitigated via dynamic live watermark + velocity caps.
- **Secret management:** Store `ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, and `SESSION_SECRET` in Vercel Encrypted Env / AWS KMS with annual key rotation (ciphertext already carries a `v1:` version prefix for zero-downtime key rotation!).
- **Database immutability:** Run `prisma/audit_triggers.sql` and revoke `UPDATE`/`DELETE`/`TRUNCATE` on `"AuditLog"` from the app database role; ship periodic head hashes to external WORM storage (e.g., S3 Object Lock).
- **Webhook authentication:** Require HMAC verification with `GATEWAY_WEBHOOK_SECRET` when connecting live Exotel / Meta / MSG91 webhooks.
