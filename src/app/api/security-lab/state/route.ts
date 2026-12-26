import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  DEMO_SIM_COOKIE_NAME,
  DEMO_SIM_STATES,
  createSignedDemoCookie,
  isDemoMode,
  readSignedDemoCookie,
  resolveDemoGateInputs,
} from "@/lib/demo-mode";
import { checkDeviceToken, checkOfficeIp, logBlockedAttempt } from "@/lib/security-gate";
import { shouldUseSecureCookie } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

const stateSchema = z.object({
  state: z.enum(["office_registered", "office_unregistered", "outside_office"]),
});

async function evaluateAndLog(state: "office_registered" | "office_unregistered" | "outside_office", recordAudit: boolean) {
  const meta = DEMO_SIM_STATES[state];
  const sim = await resolveDemoGateInputs(await createSignedDemoCookie(state));

  // Runs through the EXACT same IP allowlist + device token verification functions
  const ipCheck = await checkOfficeIp(sim.ipAddress);
  const deviceCheck = await checkDeviceToken(sim.deviceToken, sim.ipAddress);
  const allow = ipCheck.allowed && deviceCheck.approved;
  const reason = !ipCheck.allowed ? "IP_NOT_ALLOWED" : deviceCheck.approved ? "ALLOW" : deviceCheck.reason;

  let auditEntry = null;
  let blockedLog = null;

  if (recordAudit) {
    if (!allow) {
      blockedLog = await logBlockedAttempt({
        reason,
        ipAddress: sim.ipAddress,
        path: "/students",
        method: "GET",
        detail: `[DEMO_MODE simulated input] ${meta.label} evaluated by real gate.`,
      });
      auditEntry = await prisma.auditLog.findFirst({
        where: { entityId: blockedLog.id },
        orderBy: { seq: "desc" },
      });
    } else {
      auditEntry = await appendAuditLog({
        actorEmail: "security-lab@educrm.in",
        actorRole: "SIMULATION",
        deviceId: deviceCheck.device?.id ?? null,
        deviceLabel: deviceCheck.device?.label ?? "Simulated Office Desk",
        ipAddress: sim.ipAddress,
        action: "GATE_ALLOW_CHECK",
        entityType: "Security",
        metadata: {
          simulatedState: state,
          matchedIpRule: ipCheck.matchedRule,
          deviceCode: deviceCheck.device?.deviceCode ?? null,
        },
      });
    }
  } else {
    auditEntry = await prisma.auditLog.findFirst({ orderBy: { seq: "desc" } });
  }

  return {
    state,
    meta,
    decision: {
      allow,
      reason,
      ipAddress: sim.ipAddress,
      ipAllowed: ipCheck.allowed,
      matchedRule: ipCheck.matchedRule,
      deviceApproved: deviceCheck.approved,
      deviceCode: deviceCheck.device?.deviceCode ?? null,
    },
    blockedLog,
    auditEntry: auditEntry
      ? {
          seq: auditEntry.seq,
          action: auditEntry.action,
          ipAddress: auditEntry.ipAddress,
          actorRole: auditEntry.actorRole,
          prevHash: auditEntry.prevHash,
          rowHash: auditEntry.rowHash,
          createdAt: auditEntry.createdAt,
        }
      : null,
  };
}

export async function GET() {
  if (!isDemoMode()) {
    return NextResponse.json({ error: "Security Lab is only enabled when DEMO_MODE=true." }, { status: 404 });
  }
  const cookieStore = await cookies();
  const current = await readSignedDemoCookie(cookieStore.get(DEMO_SIM_COOKIE_NAME)?.value);
  const result = await evaluateAndLog(current, false);
  return NextResponse.json(result);
}

export async function POST(request: Request) {
  if (!isDemoMode()) {
    return NextResponse.json({ error: "Security Lab is only enabled when DEMO_MODE=true." }, { status: 404 });
  }
  const parsed = stateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid simulation state." }, { status: 400 });
  }

  const result = await evaluateAndLog(parsed.data.state, true);
  const signedCookie = await createSignedDemoCookie(parsed.data.state);

  const response = NextResponse.json(result);
  response.cookies.set({
    name: DEMO_SIM_COOKIE_NAME,
    value: signedCookie,
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 3600,
  });
  return response;
}
