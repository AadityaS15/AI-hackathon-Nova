/**
 * Hardening Verification Test:
 * 1. Logs in as TEAM_LEAD, COUNSELLOR, and MANAGER.
 * 2. Asserts COUNSELLOR cannot read or add follow-ups on another counsellor's student.
 * 3. Asserts TEAM_LEAD can only read/list students in their own team (403 on other teams).
 * 4. Asserts MANAGER can read students across all teams (200).
 * 5. Asserts every protected page view (/dashboard, /gateway, /pipeline, /students, /students/[id])
 *    creates an AuditLog row via appendAuditLog.
 *
 * Usage: set -a && source .env && set +a && npx tsx scripts/test-hardening.ts [BASE_URL]
 */
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE_URL = (process.argv[2] || process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const STAFF_PASS = process.env.DEMO_STAFF_PASSWORD || "Staff@EduCRM2026!";

function cookieHeader(res: Response): string {
  return (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: HTTP ${res.status}`);
  return cookieHeader(res);
}

async function main() {
  console.log(`Running Hardening Test against ${BASE_URL}\n`);
  const prisma = new PrismaClient();

  const [leadUser, priyaUser] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "rohan.mehta@educrm.in" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "priya.nair@educrm.in" } }),
  ]);

  const [inTeamStudent, outOfTeamStudent, priyaStudent, otherCounsellorStudent] = await Promise.all([
    prisma.student.findFirstOrThrow({
      where: { assignedTo: { teamName: leadUser.teamName } },
      select: { id: true, assignedTo: { select: { teamName: true } } },
    }),
    prisma.student.findFirstOrThrow({
      where: { assignedTo: { teamName: { not: leadUser.teamName } } },
      select: { id: true, assignedTo: { select: { teamName: true } } },
    }),
    prisma.student.findFirstOrThrow({
      where: { assignedToId: priyaUser.id },
      select: { id: true },
    }),
    prisma.student.findFirstOrThrow({
      where: { assignedToId: { not: priyaUser.id } },
      select: { id: true },
    }),
  ]);

  const [leadCookie, priyaCookie, managerCookie] = await Promise.all([
    login("rohan.mehta@educrm.in", STAFF_PASS),
    login("priya.nair@educrm.in", STAFF_PASS),
    login("ananya.iyer@educrm.in", STAFF_PASS),
  ]);

  // 1. Counsellor isolation
  const cOther = await fetch(`${BASE_URL}/api/students/${otherCounsellorStudent.id}`, {
    headers: { cookie: priyaCookie },
  });
  assert.equal(cOther.status, 403, `COUNSELLOR expected 403 on other student, got ${cOther.status}`);
  const cFollow = await fetch(`${BASE_URL}/api/followups`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: priyaCookie },
    body: JSON.stringify({
      studentId: otherCounsellorStudent.id,
      title: "Out of scope follow-up",
      channel: "CALL",
      dueAt: new Date(Date.now() + 3_600_000).toISOString(),
    }),
  });
  assert.equal(cFollow.status, 403, `COUNSELLOR expected 403 on other follow-up, got ${cFollow.status}`);
  console.log("PASS: COUNSELLOR blocked from other counsellor's student & follow-up (403)");

  // 2. Team Lead isolation
  const tlOwn = await fetch(`${BASE_URL}/api/students/${inTeamStudent.id}`, {
    headers: { cookie: leadCookie },
  });
  assert.equal(tlOwn.status, 200, `TEAM_LEAD expected 200 on own-team student, got ${tlOwn.status}`);

  const tlOut = await fetch(`${BASE_URL}/api/students/${outOfTeamStudent.id}`, {
    headers: { cookie: leadCookie },
  });
  assert.equal(tlOut.status, 403, `TEAM_LEAD expected 403 on out-of-team student, got ${tlOut.status}`);

  const tlListRes = await fetch(`${BASE_URL}/api/students?page=1&pageSize=25`, {
    headers: { cookie: leadCookie },
  });
  assert.equal(tlListRes.status, 200);
  const tlListJson = (await tlListRes.json()) as {
    items: Array<{ assignedTo: { teamName: string } | null }>;
  };
  assert.ok(tlListJson.items.length > 0, "TEAM_LEAD list returned 0 students");
  for (const s of tlListJson.items) {
    assert.equal(
      s.assignedTo?.teamName,
      leadUser.teamName,
      `TEAM_LEAD list leaked student from team ${s.assignedTo?.teamName}`
    );
  }
  console.log(`PASS: TEAM_LEAD scoped strictly to ${leadUser.teamName} (403 out-of-team, list clean)`);

  // 3. Manager sees all teams
  const mgrOut = await fetch(`${BASE_URL}/api/students/${outOfTeamStudent.id}`, {
    headers: { cookie: managerCookie },
  });
  assert.equal(mgrOut.status, 200, `MANAGER expected 200 on any student, got ${mgrOut.status}`);
  console.log("PASS: MANAGER can access students across all teams (200)");

  // 4. Every protected page view writes an AuditLog row
  const pageChecks: Array<{ path: string; expectedAction: string }> = [
    { path: "/dashboard", expectedAction: "DASHBOARD_VIEW" },
    { path: "/gateway", expectedAction: "GATEWAY_HUB_VIEW" },
    { path: "/pipeline", expectedAction: "PIPELINE_VIEW" },
    { path: "/students", expectedAction: "STUDENTS_PAGE_VIEW" },
    { path: `/students/${priyaStudent.id}`, expectedAction: "STUDENT_PAGE_VIEW" },
  ];

  for (const check of pageChecks) {
    const before = await prisma.auditLog.count({
      where: { actorId: priyaUser.id, action: check.expectedAction },
    });
    const res = await fetch(`${BASE_URL}${check.path}`, {
      headers: { cookie: priyaCookie },
    });
    assert.equal(res.status, 200, `Page ${check.path} expected 200, got ${res.status}`);
    const after = await prisma.auditLog.count({
      where: { actorId: priyaUser.id, action: check.expectedAction },
    });
    assert.ok(
      after > before,
      `Expected ${check.expectedAction} audit row after visiting ${check.path} (before=${before}, after=${after})`
    );
    console.log(`PASS: ${check.path} wrote ${check.expectedAction} audit row`);
  }

  await prisma.$disconnect();
  console.log("\nAll hardening checks passed!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
