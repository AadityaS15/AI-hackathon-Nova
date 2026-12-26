/**
 * Pure IP parsing and CIDR matching helper safe for both Edge Runtime and Node.js.
 */

export function normalizeIp(raw: string | null | undefined): string {
  if (!raw) return "0.0.0.0";
  let ip = raw.trim();
  // Take first IP in a comma-separated forwarded chain
  if (ip.includes(",")) {
    ip = ip.split(",")[0].trim();
  }
  // Strip IPv4-mapped IPv6 prefix (::ffff:127.0.0.1 -> 127.0.0.1)
  if (ip.toLowerCase().startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  // Strip brackets around IPv6 if present
  if (ip.startsWith("[") && ip.includes("]")) {
    ip = ip.slice(1, ip.indexOf("]"));
  }
  // Strip port on IPv4 (e.g. 127.0.0.1:54321)
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(":")[0];
  }
  return ip || "0.0.0.0";
}

export function extractClientIp(headers: Headers): string {
  // Prefer platform-set trusted headers on Vercel / Cloudflare first
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) return normalizeIp(vercel);

  const cf = headers.get("cf-connecting-ip");
  if (cf) return normalizeIp(cf);

  const realIp = headers.get("x-real-ip");
  if (realIp) return normalizeIp(realIp);

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return normalizeIp(forwarded);

  return "127.0.0.1";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    num = (num << 8) | oct;
  }
  return num >>> 0;
}

function expandIpv6(ip: string): string | null {
  if (!ip.includes(":")) return null;
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const full = [...left, ...Array(missing).fill("0"), ...right];
  if (full.length !== 8) return null;
  for (const h of full) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(h)) return null;
  }
  return full.map((h) => h.toLowerCase().padStart(4, "0")).join(":");
}

export function ipMatchesCidr(candidateRaw: string, cidrRaw: string): boolean {
  const candidate = normalizeIp(candidateRaw);
  const rule = cidrRaw.trim();
  if (!rule) return false;

  // Treat localhost aliases consistently for exact loopback rules
  const isLoopback = (v: string) => v === "127.0.0.1" || v === "::1";
  if ((rule === "127.0.0.1" || rule === "::1") && isLoopback(candidate)) {
    return true;
  }

  if (!rule.includes("/")) {
    const ruleNorm = normalizeIp(rule);
    if (candidate === ruleNorm) return true;
    const c6 = expandIpv6(candidate);
    const r6 = expandIpv6(ruleNorm);
    return Boolean(c6 && r6 && c6 === r6);
  }

  const [baseRaw, prefixStr] = rule.split("/");
  const base = normalizeIp(baseRaw);
  const prefix = Number.parseInt(prefixStr, 10);
  if (!Number.isFinite(prefix) || prefix < 0) return false;

  const c4 = ipv4ToInt(candidate);
  const b4 = ipv4ToInt(base);
  if (c4 !== null && b4 !== null) {
    if (prefix > 32) return false;
    if (prefix === 0) return true;
    const mask = (0xffffffff << (32 - prefix)) >>> 0;
    return (c4 & mask) === (b4 & mask);
  }

  const c6 = expandIpv6(candidate);
  const b6 = expandIpv6(base);
  if (c6 && b6) {
    if (prefix > 128) return false;
    const cHex = c6.replaceAll(":", "");
    const bHex = b6.replaceAll(":", "");
    const fullNibbles = Math.floor(prefix / 4);
    if (cHex.slice(0, fullNibbles) !== bHex.slice(0, fullNibbles)) return false;
    const remBits = prefix % 4;
    if (remBits === 0) return true;
    const mask = (0xf << (4 - remBits)) & 0xf;
    const cn = Number.parseInt(cHex[fullNibbles], 16);
    const bn = Number.parseInt(bHex[fullNibbles], 16);
    return (cn & mask) === (bn & mask);
  }

  return false;
}

export function isValidCidrOrIp(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (!trimmed.includes("/")) {
    return ipv4ToInt(normalizeIp(trimmed)) !== null || expandIpv6(normalizeIp(trimmed)) !== null;
  }
  const parts = trimmed.split("/");
  if (parts.length !== 2 || !/^\d+$/.test(parts[1])) return false;
  const prefix = Number.parseInt(parts[1], 10);
  if (ipv4ToInt(normalizeIp(parts[0])) !== null) return prefix >= 0 && prefix <= 32;
  if (expandIpv6(normalizeIp(parts[0])) !== null) return prefix >= 0 && prefix <= 128;
  return false;
}

export function getBootstrapIps(): string[] {
  const raw = process.env.BOOTSTRAP_OFFICE_IPS ?? "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
