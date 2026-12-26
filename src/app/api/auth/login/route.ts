import { NextResponse } from "next/server";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import {
  DEVICE_COOKIE_NAME,
  checkDeviceToken,
  checkOfficeIp,
  logBlockedAttempt,
} from "@/lib/security-gate";
import { createSessionRecord, setSessionCookie } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { DEMO_SIM_COOKIE_NAME, isDemoMode, resolveDemoGateInputs } from "@/lib/demo-mode";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60_000;
const DEMO_LOCKOUT_DURATION_MS = 60_000; // Shorter lockout in public demo so published accounts aren't jammed

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(request: Request) {
  const cookieStore = await cookies();
  let ipAddress = extractClientIp(request.headers);
  let deviceToken = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  if (isDemoMode()) {
    const sim = await resolveDemoGateInputs(cookieStore.get(DEMO_SIM_COOKIE_NAME)?.value);
    ipAddress = sim.ipAddress;
    deviceToken = sim.deviceToken;
  }
  const userAgent = request.headers.get("user-agent") ?? "";

  const ipCheck = await checkOfficeIp(ipAddress);
  if (!ipCheck.allowed) {
    const logged = await logBlockedAttempt({
      reason: "IP_NOT_ALLOWED",
      ipAddress,
      path: "/api/auth/login",
      method: "POST",
      userAgent,
      detail: "Login attempt rejected from IP outside office allowlist.",
    });
    return NextResponse.json(
      { error: "Login is restricted to the approved office network.", ref: logged.id },
      { status: 403 }
    );
  }

  let parsed;
  try {
    parsed = loginSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.active) {
    await appendAuditLog({
      actorEmail: email,
      actorRole: "UNKNOWN",
      ipAddress,
      action: "LOGIN_FAILED",
      entityType: "Session",
      metadata: { reason: "USER_NOT_FOUND" },
    });
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  // Enforce lockout after 5 consecutive failed logins
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutesLeft = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000));
    await appendAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      ipAddress,
      action: "LOGIN_LOCKED",
      entityType: "Session",
      metadata: { minutesLeft },
    });
    return NextResponse.json(
      {
        error: `Account locked due to repeated failed attempts. Try again in ${minutesLeft} minute(s).`,
        locked: true,
      },
      { status: 423 }
    );
  }

  if (!verifyPassword(parsed.data.password, user.passwordHash)) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const lockNow = nextAttempts >= MAX_FAILED_ATTEMPTS;
    const lockMs = isDemoMode() ? DEMO_LOCKOUT_DURATION_MS : LOCKOUT_DURATION_MS;
    const lockMinutesLabel = isDemoMode() ? "1 minute" : "15 minutes";
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: lockNow ? 0 : nextAttempts,
        lockedUntil: lockNow ? new Date(Date.now() + lockMs) : null,
      },
    });
    await appendAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      ipAddress,
      action: lockNow ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
      entityType: "Session",
      metadata: { reason: "INVALID_CREDENTIALS", attempts: nextAttempts, locked: lockNow },
    });
    return NextResponse.json(
      {
        error: lockNow
          ? `Account locked for ${lockMinutesLabel} after 5 failed login attempts.`
          : `Invalid email or password. ${MAX_FAILED_ATTEMPTS - nextAttempts} attempt(s) left before lockout.`,
        locked: lockNow,
      },
      { status: lockNow ? 423 : 401 }
    );
  }

  // Reset failed attempt counter on valid password
  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  const deviceCheck = await checkDeviceToken(deviceToken, ipAddress);

  // Non-admins CANNOT sign in without an admin-approved office device token.
  // Admins MAY sign in from inside the office IP allowlist solely to bootstrap & approve devices.
  if (!deviceCheck.approved && user.role !== "ADMIN") {
    const logged = await logBlockedAttempt({
      reason: deviceCheck.reason,
      ipAddress,
      path: "/api/auth/login",
      method: "POST",
      userAgent,
      userId: user.id,
      userEmail: user.email,
      deviceId: deviceCheck.device?.id ?? null,
      detail: `Non-admin login (${user.role}) denied because this device is not approved.`,
    });
    return NextResponse.json(
      {
        error:
          deviceCheck.reason === "DEVICE_PENDING"
            ? "This device registration is still pending admin approval."
            : deviceCheck.reason === "DEVICE_REVOKED"
              ? "This device has been revoked by an administrator."
              : "This device is not registered and approved yet. Please register it from the office network.",
        reason: deviceCheck.reason,
        ref: logged.id,
      },
      { status: 403 }
    );
  }

  const { rawToken, expiresAt, session } = await createSessionRecord({
    userId: user.id,
    deviceId: deviceCheck.device?.id ?? null,
    ipAddress,
    userAgent,
  });

  await appendAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    deviceId: deviceCheck.device?.id ?? null,
    deviceLabel: deviceCheck.device?.label ?? null,
    ipAddress,
    action: deviceCheck.approved ? "LOGIN_SUCCESS" : "ADMIN_BOOTSTRAP_LOGIN",
    entityType: "Session",
    entityId: session.id,
    metadata: {
      deviceApproved: deviceCheck.approved,
      matchedIpRule: ipCheck.matchedRule,
    },
  });

  const redirectTo = deviceCheck.approved
    ? user.role === "ADMIN"
      ? "/admin/security"
      : "/dashboard"
    : "/admin/devices";

  const response = NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      teamName: user.teamName,
    },
    deviceApproved: deviceCheck.approved,
    redirectTo,
  });
  setSessionCookie(response, rawToken, expiresAt);
  return response;
}
