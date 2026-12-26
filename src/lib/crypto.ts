import "server-only";
import crypto from "node:crypto";

const AES_ALGO = "aes-256-gcm";
const IV_BYTES = 12;

function parseKey(envValue: string | undefined, name: string): Buffer {
  if (!envValue) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  const trimmed = envValue.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const b64 = Buffer.from(trimmed, "base64");
  if (b64.length === 32) {
    return b64;
  }
  throw new Error(`${name} must be a 32-byte key encoded as 64 hex chars or base64.`);
}

let cachedEncKey: Buffer | null = null;
let cachedBlindKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (!cachedEncKey) {
    cachedEncKey = parseKey(process.env.ENCRYPTION_KEY, "ENCRYPTION_KEY");
  }
  return cachedEncKey;
}

function getBlindIndexKey(): Buffer {
  if (!cachedBlindKey) {
    const raw = process.env.BLIND_INDEX_KEY;
    if (raw) {
      cachedBlindKey = parseKey(raw, "BLIND_INDEX_KEY");
    } else {
      // Derive an independent subkey via HKDF-SHA256 from ENCRYPTION_KEY
      const ikm = getEncryptionKey();
      cachedBlindKey = Buffer.from(
        crypto.hkdfSync("sha256", ikm, "educrm-blind-index-salt", "pii-lookup-v1", 32)
      );
    }
  }
  return cachedBlindKey;
}

/**
 * Encrypts sensitive PII (phone, email) using AES-256-GCM.
 * Format: v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>
 */
export function encryptPII(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts AES-256-GCM ciphertext strictly inside server memory.
 * Never send the return value to browsers, logs, or audit metadata.
 */
export function decryptPII(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted PII payload format.");
  }
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function blindIndexPhone(phone: string): string {
  return crypto
    .createHmac("sha256", getBlindIndexKey())
    .update(`phone:${normalizePhone(phone)}`)
    .digest("hex");
}

export function blindIndexEmail(email: string): string {
  return crypto
    .createHmac("sha256", getBlindIndexKey())
    .update(`email:${normalizeEmail(email)}`)
    .digest("hex");
}

/**
 * Masks Indian / international phone number so only the last 4 digits show.
 * Example: "+91 98765 43210" -> "+91 ••••• •3210"
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "•".repeat(Math.max(digits.length, 6));
  const last4 = digits.slice(-4);
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ••••• •${last4}`;
  }
  if (digits.length === 10) {
    return `+91 ••••• •${last4}`;
  }
  return `+•• ${"•".repeat(Math.max(4, digits.length - 6))}${last4}`;
}

/**
 * Masks email address so local part and domain stay protected.
 * Example: "aarav.sharma@gmail.com" -> "a••••••••a@g••••.com"
 */
export function maskEmail(email: string): string {
  const clean = normalizeEmail(email);
  const at = clean.indexOf("@");
  if (at <= 0) return "••••@••••";
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const maskedLocal =
    local.length <= 2
      ? `${local[0] ?? "•"}•`
      : `${local[0]}${"•".repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}`;
  if (dot <= 0) return `${maskedLocal}@••••`;
  const domName = domain.slice(0, dot);
  const tld = domain.slice(dot);
  const maskedDom = `${domName[0]}${"•".repeat(Math.min(4, Math.max(2, domName.length - 1)))}`;
  return `${maskedLocal}@${maskedDom}${tld}`;
}

/**
 * Scrubs accidental raw phone numbers or email addresses from free-text logs/messages.
 */
export function scrubPII(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[REDACTED_PHONE]")
    .replace(/\b\d{10,13}\b/g, "[REDACTED_NUMBER]");
}

/**
 * Secure password hashing using Node built-in scrypt (no native addon issues).
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message, "utf8").digest("hex");
}
