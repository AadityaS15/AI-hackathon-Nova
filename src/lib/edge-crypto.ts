/**
 * Edge-runtime compatible HMAC-SHA256 signing helper using Web Crypto API.
 * Used so middleware can authenticate internal verification requests to /api/internal/gate.
 */

const INTERNAL_GATE_SECRET =
  process.env.SESSION_SECRET || "dev-only-internal-gate-secret-change-in-env";

async function importKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signInternalGatePayload(payload: string): Promise<string> {
  const key = await importKey(INTERNAL_GATE_SECRET);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return toHex(sig);
}

export async function verifyInternalGatePayload(payload: string, signatureHex: string): Promise<boolean> {
  if (!signatureHex || !/^[0-9a-f]{64}$/.test(signatureHex)) return false;
  const expected = await signInternalGatePayload(payload);
  // Constant-time comparison
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ signatureHex.charCodeAt(i);
  }
  return diff === 0;
}
