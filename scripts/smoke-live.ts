/**
 * Stage 2 Live Smoke Test against deployed Vercel URL.
 * Usage: npx tsx scripts/smoke-live.ts https://educrm-one.vercel.app
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE_URL = (process.argv[2] || process.env.LIVE_URL || "https://educrm-one.vercel.app").replace(/\/$/, "");
const ADMIN_PASS = process.env.DEMO_ADMIN_PASSWORD || "Admin@EduCRM2026!";
const STAFF_PASS = process.env.DEMO_STAFF_PASSWORD || "Staff@EduCRM2026!";

const ROLES = [
  { role: "ADMIN", email: "admin@educrm.in", password: ADMIN_PASS },
  { role: "MANAGER", email: "ananya.iyer@educrm.in", password: STAFF_PASS },
  { role: "TEAM_LEAD", email: "rohan.mehta@educrm.in", password: STAFF_PASS },
  { role: "COUNSELLOR", email: "priya.nair@educrm.in", password: STAFF_PASS },
];

function extractCookieMap(res: Response, current: Record<string, string> = {}): Record<string, string> {
  const next = { ...current };
  const setCookies = res.headers.getSetCookie?.() ?? [];
  for (const c of setCookies) {
    const first = c.split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (v) next[k] = v;
      else delete next[k];
    }
  }
  return next;
}

function cookieHeader(map: Record<string, string>): string {
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function decryptPII(payload: string, key: Buffer): string {
  const [ver, ivB64, tagB64, ctB64] = payload.split(":");
  if (ver !== "v1") throw new Error("Unexpected ciphertext version");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8");
}

async function main() {
  console.log(`Running EduCRM Live Smoke Test against ${BASE_URL}\n`);
  const prisma = new PrismaClient();
  const failures: string[] = [];

  const check = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`PASS: ${name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`FAIL: ${name} -> ${msg}`);
      failures.push(`${name}: ${msg}`);
    }
  };

  // 1. /security-lab loads without login + 3 states allow/block
  await check("/security-lab loads without login and 3 states allow/block", async () => {
    const pageRes = await fetch(`${BASE_URL}/security-lab`);
    assert.equal(pageRes.status, 200, `Expected /security-lab 200, got ${pageRes.status}`);

    const stateExpectations: Array<{ state: string; allow: boolean; studentStatus: number }> = [
      { state: "office_registered", allow: true, studentStatus: 401 }, // passes gate, hits session auth
      { state: "office_unregistered", allow: false, studentStatus: 403 }, // blocked by gate (DEVICE_MISSING)
      { state: "outside_office", allow: false, studentStatus: 403 }, // blocked by gate (IP_NOT_ALLOWED)
    ];

    for (const exp of stateExpectations) {
      const sRes = await fetch(`${BASE_URL}/api/security-lab/state`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state: exp.state }),
      });
      assert.equal(sRes.status, 200, `State ${exp.state} HTTP ${sRes.status}`);
      const sJson = (await sRes.json()) as { decision: { allow: boolean } };
      assert.equal(sJson.decision.allow, exp.allow, `State ${exp.state} decision.allow mismatch`);

      const cookies = extractCookieMap(sRes);
      const gateProbe = await fetch(`${BASE_URL}/api/students`, {
        headers: { cookie: cookieHeader(cookies) },
      });
      assert.equal(
        gateProbe.status,
        exp.studentStatus,
        `State ${exp.state} /api/students expected ${exp.studentStatus}, got ${gateProbe.status}`
      );
    }
  });

  // 2. All 4 roles log in
  const roleCookies: Record<string, Record<string, string>> = {};
  await check("All 4 roles log in", async () => {
    for (const r of ROLES) {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: r.email, password: r.password }),
      });
      assert.equal(res.status, 200, `${r.role} login failed with HTTP ${res.status}`);
      const body = (await res.json()) as { ok: boolean; user: { role: string } };
      assert.equal(body.ok, true);
      assert.equal(body.user.role, r.role);
      roleCookies[r.role] = extractCookieMap(res);
    }
  });

  // 3. Counsellor cannot open another counsellor's student OR attach a follow-up to it
  await check("Counsellor cannot open or add follow-ups on another counsellor's student", async () => {
    const priya = await prisma.user.findUnique({ where: { email: "priya.nair@educrm.in" }, select: { id: true } });
    assert.ok(priya, "Priya not found");
    const otherStudent = await prisma.student.findFirst({
      where: { assignedToId: { not: priya.id } },
      select: { id: true },
    });
    assert.ok(otherStudent, "No student assigned to another counsellor");
    const res = await fetch(`${BASE_URL}/api/students/${otherStudent.id}`, {
      headers: { cookie: cookieHeader(roleCookies.COUNSELLOR || {}) },
    });
    assert.equal(res.status, 403, `Expected 403 for other counsellor's student, got ${res.status}`);

    const followRes = await fetch(`${BASE_URL}/api/followups`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: cookieHeader(roleCookies.COUNSELLOR || {}),
      },
      body: JSON.stringify({
        studentId: otherStudent.id,
        title: "Unauthorized cross-counsellor test",
        channel: "CALL",
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    });
    assert.equal(followRes.status, 403, `Expected 403 for cross-counsellor follow-up, got ${followRes.status}`);
  });

  // 4. No response contains a raw phone or email
  await check("No response contains a raw phone or email across all roles", async () => {
    const rawKey = (process.env.ENCRYPTION_KEY || "").trim();
    assert.ok(rawKey.length >= 32, "ENCRYPTION_KEY env required for PII leak check");
    const key = /^[0-9a-fA-F]{64}$/.test(rawKey) ? Buffer.from(rawKey, "hex") : Buffer.from(rawKey, "base64");

    const students = await prisma.student.findMany({
      take: 40,
      select: { id: true, phoneEncrypted: true, emailEncrypted: true },
    });
    const needles = new Set<string>();
    for (const s of students) {
      const p = decryptPII(s.phoneEncrypted, key).replace(/\D/g, "");
      if (p.length >= 10) needles.add(p.slice(-10));
      const e = decryptPII(s.emailEncrypted, key).toLowerCase();
      if (e.includes("@")) needles.add(e);
    }

    const routes = [
      "/api/auth/me",
      "/api/students?page=1&pageSize=25",
      "/api/followups",
      "/api/analytics",
      "/api/staff",
      "/api/admin/ips",
      "/api/admin/devices",
      "/api/admin/blocked?pageSize=25",
      "/api/admin/audit?pageSize=25",
    ];

    await Promise.all(
      ROLES.map(async (r) => {
        const c = cookieHeader(roleCookies[r.role] || {});
        await Promise.all(
          routes.map(async (route) => {
            const res = await fetch(`${BASE_URL}${route}`, { headers: { cookie: c } });
            const text = (await res.text()).toLowerCase();
            for (const n of needles) {
              assert.ok(!text.includes(n), `PII leak for ${r.role} on ${route}: matched ${n}`);
            }
          })
        );
      })
    );
  });

  // 5. Export returns 403
  await check("Export endpoint returns 403", async () => {
    const res = await fetch(`${BASE_URL}/api/students/export`, {
      headers: { cookie: cookieHeader(roleCookies.ADMIN || {}) },
    });
    assert.equal(res.status, 403, `Expected 403 on /api/students/export, got ${res.status}`);
  });

  // 6. /chat creates a lead, message appears on timeline, and re-using phone in a fresh session leaks nothing
  await check("Public /chat creates lead on timeline and leaks nothing on repeat phone", async () => {
    const uniqueTag = crypto.randomBytes(4).toString("hex");
    const uniquePhone = `+91 98${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    const uniqueEmail = `smoke.${uniqueTag}@example.com`;
    const uniqueMsg = `SmokeTest live chat ping ${uniqueTag}`;

    const chatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fullName: "Smoke Chat Tester",
        phone: uniquePhone,
        email: uniqueEmail,
        programInterest: "B.Tech Computer Science & AI",
        city: "Bengaluru",
        message: uniqueMsg,
      }),
    });
    assert.equal(chatRes.status, 201, `Chat POST failed: ${chatRes.status}`);
    const chatJson = (await chatRes.json()) as { referenceCode: string };
    assert.ok(chatJson.referenceCode, "Expected referenceCode for newly created lead");

    const student = await prisma.student.findUnique({
      where: { studentCode: chatJson.referenceCode },
      select: { id: true },
    });
    assert.ok(student, "Chat student not found in DB");

    const detailRes = await fetch(`${BASE_URL}/api/students/${student.id}`, {
      headers: { cookie: cookieHeader(roleCookies.ADMIN || {}) },
    });
    assert.equal(detailRes.status, 200, `Detail fetch failed: ${detailRes.status}`);
    const detailJson = (await detailRes.json()) as { student: { interactions: Array<{ body: string }> } };
    assert.ok(
      detailJson.student.interactions.some((i) => i.body.includes(uniqueMsg)),
      "Chat message did not appear on student timeline"
    );

    // Repeat submission with SAME phone from a fresh incognito-like request (no cookies):
    // must NOT return referenceCode, history, or a session cookie.
    const repeatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fullName: "Attacker Probe",
        phone: uniquePhone,
        email: `other.${uniqueTag}@example.com`,
        message: `Probe ${uniqueTag}`,
      }),
    });
    assert.equal(repeatRes.status, 201);
    const repeatJson = (await repeatRes.json()) as { referenceCode: string | null; message: unknown };
    assert.equal(repeatJson.referenceCode, null, "Repeat chat leaked referenceCode for existing student");
    assert.equal(repeatJson.message, null, "Repeat chat leaked message object for existing student");
    const repeatCookies = extractCookieMap(repeatRes);
    assert.ok(!repeatCookies.educrm_chat_sid, "Repeat chat issued session cookie for existing student");
  });

  // 7. 5 bad passwords lock a test account (then unlock it)
  await check("5 bad passwords lock account then unlock", async () => {
    const testEmail = "siddharth.joshi@educrm.in";
    await prisma.user.update({
      where: { email: testEmail },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    for (let i = 1; i <= 4; i++) {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: testEmail, password: "WrongPassword123!" }),
      });
      assert.equal(res.status, 401, `Attempt ${i} expected 401, got ${res.status}`);
    }

    const fifth = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: "WrongPassword123!" }),
    });
    assert.equal(fifth.status, 423, `5th attempt expected 423 Locked, got ${fifth.status}`);

    // Confirm even valid password is blocked while locked
    const whileLocked = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: STAFF_PASS }),
    });
    assert.equal(whileLocked.status, 423, `Expected 423 while locked, got ${whileLocked.status}`);

    // Unlock cleanly
    await prisma.user.update({
      where: { email: testEmail },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  });

  // 8. Audit chain verification passes
  await check("Audit chain verification passes", async () => {
    const res = await fetch(`${BASE_URL}/api/admin/audit/verify`, {
      headers: { cookie: cookieHeader(roleCookies.ADMIN || {}) },
    });
    assert.equal(res.status, 200, `Verify failed with HTTP ${res.status}`);
    const data = (await res.json()) as { valid: boolean; totalChecked: number; brokenReason: string | null };
    assert.equal(data.valid, true, `Audit chain invalid: ${data.brokenReason}`);
    assert.ok(data.totalChecked > 0, "No audit rows checked");
  });

  await prisma.$disconnect();

  if (failures.length > 0) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll 8 live smoke checks passed!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
