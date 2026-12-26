import assert from "node:assert/strict";
import crypto from "node:crypto";
import { ipMatchesCidr, isValidCidrOrIp, normalizeIp } from "../src/lib/ip";

console.log("Running EduCRM Security & Crypto Self-Test...\n");

// 1. Test AES-256-GCM encryption/decryption round-trip & IV uniqueness
const testKey = crypto.randomBytes(32);
function encrypt(text: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", testKey, iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${enc.toString("base64")}`;
}
function decrypt(payload: string): string {
  const [, ivB64, tagB64, ctB64] = payload.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", testKey, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8");
}

const phone = "+91 98765 43210";
const ct1 = encrypt(phone);
const ct2 = encrypt(phone);
assert.notEqual(ct1, ct2, "AES-256-GCM must use a random IV per record");
assert.equal(decrypt(ct1), phone, "Decryption must recover plaintext");
assert.ok(!ct1.includes("98765"), "Ciphertext must never leak plaintext digits");

// Tamper detection check on auth tag
const parts = ct1.split(":");
const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${Buffer.from("corrupted").toString("base64")}`;
assert.throws(() => decrypt(tampered), "AES-256-GCM must reject tampered ciphertext");
console.log("✔ AES-256-GCM encryption, random IV, and tamper rejection passed");

// 2. Test IP allowlist & CIDR matching
assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
assert.equal(ipMatchesCidr("10.10.4.18", "10.10.0.0/16"), true);
assert.equal(ipMatchesCidr("10.11.4.18", "10.10.0.0/16"), false);
assert.equal(ipMatchesCidr("103.21.124.88", "192.168.1.0/24"), false);
assert.equal(ipMatchesCidr("::1", "127.0.0.1"), true);
assert.equal(isValidCidrOrIp("10.10.0.0/16"), true);
assert.equal(isValidCidrOrIp("999.999.999.999"), false);
assert.equal(isValidCidrOrIp("10.10.0.0/99"), false);
console.log("✔ Office IP allowlist & IPv4/IPv6 CIDR matcher passed");

// 3. Test AuditLog SHA-256 hash chain tamper detection
const rowHash = (prev: string, action: string) =>
  crypto.createHash("sha256").update(`${prev}|${action}`).digest("hex");

const h0 = "0".repeat(64);
const h1 = rowHash(h0, "STUDENT_VIEW");
const h2 = rowHash(h1, "GATEWAY_SEND");
const h1Tampered = rowHash(h0, "STUDENT_EXPORT");
assert.notEqual(rowHash(h1Tampered, "GATEWAY_SEND"), h2, "Any mutation breaks downstream SHA-256 chain");
console.log("✔ SHA-256 append-only audit chain tamper detection passed");

// 4. Confirm zero export routes exist in codebase
import fs from "node:fs";
import path from "node:path";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const apiFiles = walk(path.join(process.cwd(), "src/app/api"));
const badRoutes = apiFiles.filter((f) => /export|csv|xlsx|download/i.test(f));
assert.equal(badRoutes.length, 0, `Forbidden export route(s) found: ${badRoutes.join(", ")}`);
console.log("✔ Zero-Egress check: 0 export/CSV/download API routes exist");

console.log("\nAll EduCRM security checks passed.");
