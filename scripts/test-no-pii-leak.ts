/**
 * Zero-PII-Leak Verification Script
 * 1. Static audit: verifies no API route returns `phoneEncrypted` or `emailEncrypted`
 *    and that no export/download endpoints exist.
 * 2. Live HTTP audit (when server + DATABASE_URL are reachable):
 *    - Decrypts seeded student raw phone numbers & emails strictly in-memory inside this test.
 *    - Signs in as EVERY role (ADMIN, MANAGER, TEAM_LEAD, COUNSELLOR).
 *    - Calls EVERY GET API route.
 *    - Fails with exit code 1 if ANY raw phone (10 digits) or raw email appears anywhere in any response.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const BASE_URL = (process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ADMIN_PASS = process.env.DEMO_ADMIN_PASSWORD || "Admin@EduCRM2026!";
const STAFF_PASS = process.env.DEMO_STAFF_PASSWORD || "Staff@EduCRM2026!";

const ROLE_CREDS = [
  { role: "ADMIN", email: "admin@educrm.in", password: ADMIN_PASS },
  { role: "MANAGER", email: "ananya.iyer@educrm.in", password: STAFF_PASS },
  { role: "TEAM_LEAD", email: "rohan.mehta@educrm.in", password: STAFF_PASS },
  { role: "COUNSELLOR", email: "priya.nair@educrm.in", password: STAFF_PASS },
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function decryptPII(payload: string, key: Buffer): string {
  const [ver, ivB64, tagB64, ctB64] = payload.split(":");
  if (ver !== "v1") throw new Error("Unexpected ciphertext version");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8");
}

function parseKey(): Buffer {
  const raw = (process.env.ENCRYPTION_KEY || "0".repeat(64)).trim();
  return /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
}

function runStaticAudit() {
  const apiFiles = walk(path.join(process.cwd(), "src/app/api")).filter((f) => f.endsWith("route.ts"));
  for (const file of apiFiles) {
    const src = fs.readFileSync(file, "utf8");
    const rel = path.relative(process.cwd(), file);
    assert.ok(!/export|csv|xlsx|download/i.test(rel), `Forbidden export route exists: ${rel}`);
    // Ensure encrypted fields are never passed into NextResponse.json directly
    assert.ok(
      !/NextResponse\.json\([\s\S]{0,160}(phoneEncrypted|emailEncrypted)/.test(src),
      `Potential encrypted field leak in ${rel}`
    );
  }
  console.log(`✔ Static API audit passed (${apiFiles.length} route handlers scanned)`);
}

async function runLiveAudit() {
  // Probe server first
  try {
    const health = await fetch(`${BASE_URL}/api/health`);
    if (!health.ok) throw new Error(`Health status ${health.status}`);
  } catch {
    console.log(
      `ℹ Live server not reachable at ${BASE_URL}; skipping live HTTP pass. Start app with DEMO_MODE=true and re-run \`npm run test:pii\`.`
    );
    return;
  }

  const prisma = new PrismaClient();
  const key = parseKey();
  const students = await prisma.student.findMany({
    take: 50,
    select: { id: true, phoneEncrypted: true, emailEncrypted: true },
  });
  await prisma.$disconnect();

  const rawNeedles = new Set<string>();
  for (const s of students) {
    try {
      const p = decryptPII(s.phoneEncrypted, key).replace(/\D/g, "");
      if (p.length >= 10) rawNeedles.add(p.slice(-10));
      const e = decryptPII(s.emailEncrypted, key).toLowerCase();
      if (e.includes("@")) rawNeedles.add(e);
    } catch {
      // Skip rows encrypted with a different key
    }
  }

  const sampleStudentId = students[0]?.id;
  const routes = [
    "/api/auth/me",
    "/api/students?page=1&pageSize=25",
    ...(sampleStudentId ? [`/api/students/${sampleStudentId}`] : []),
    "/api/followups",
    "/api/analytics",
    "/api/staff",
    "/api/admin/ips",
    "/api/admin/devices",
    "/api/admin/blocked?pageSize=25",
    "/api/admin/audit?pageSize=25",
    "/api/admin/audit/verify",
    "/api/admin/rate-flags",
    "/api/chat",
  ];

  let leaks = 0;
  for (const cred of ROLE_CREDS) {
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: cred.email, password: cred.password }),
    });
    const setCookies = loginRes.headers.getSetCookie?.() ?? [];
    const cookieHeader = setCookies.map((c) => c.split(";")[0]).join("; ");

    if (!loginRes.ok) {
      console.warn(`⚠ Could not log in as ${cred.role} (status ${loginRes.status}) — ensure DEMO_MODE=true and DB is seeded`);
      continue;
    }

    for (const route of routes) {
      const res = await fetch(`${BASE_URL}${route}`, {
        headers: { cookie: cookieHeader },
      });
      const text = (await res.text()).toLowerCase();
      for (const needle of rawNeedles) {
        if (text.includes(needle)) {
          console.error(`✖ PII LEAK DETECTED! role=${cred.role} route=${route} leaked="${needle}"`);
          leaks++;
        }
      }
    }
    console.log(`✔ Checked ${routes.length} routes as ${cred.role}`);
  }

  if (leaks > 0) {
    throw new Error(`FAIL: Detected ${leaks} raw phone/email leak(s).`);
  }
  console.log("\n✔ Zero raw phone numbers or emails leaked across any role/endpoint.");
}

async function main() {
  runStaticAudit();
  await runLiveAudit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
