import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { prisma } from "./prisma";
import { generateOpaqueToken, sha256Hex } from "./crypto";
import { extractClientIp } from "./ip";
import {
  DEVICE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  checkDeviceToken,
  checkOfficeIp,
  logBlockedAttempt,
} from "./security-gate";
import { hasRoleLevel } from "./utils";
import { DEMO_SIM_COOKIE_NAME, isDemoMode, resolveDemoGateInputs } from "./demo-mode";

const SESSION_TTL_HOURS = 10; // Full working shift max
const IDLE_TIMEOUT_MS = 15 * 60_000; // 15-minute idle session timeout

export function shouldUseSecureCookie(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

export interface AuthContext {
  sessionId: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: Role;
    teamName: string;
    specialization: string;
    dailyCapacity: number;
  };
  device: {
    id: string;
    deviceCode: string;
    label: string;
    status: string;
  } | null;
  ipAddress: string;
  matchedIpRule: string | null;
  deviceApproved: boolean;
}

export async function createSessionRecord(params: {
  userId: string;
  deviceId: string | null;
  ipAddress: string;
  userAgent: string;
}) {
  const rawToken = generateOpaqueToken(36);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3_600_000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      userId: params.userId,
      deviceId: params.deviceId,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent.slice(0, 300),
      expiresAt,
    },
  });

  return { rawToken, expiresAt, session };
}

export function setSessionCookie(response: NextResponse, rawToken: string, expiresAt: Date) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function setDeviceCookie(response: NextResponse, rawToken: string) {
  const expires = new Date(Date.now() + 365 * 24 * 3_600_000); // 1 year until revoked
  response.cookies.set({
    name: DEVICE_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) return null;

  let ipAddress = extractClientIp(headerStore);
  let deviceToken = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  if (isDemoMode()) {
    const sim = await resolveDemoGateInputs(cookieStore.get(DEMO_SIM_COOKIE_NAME)?.value);
    ipAddress = sim.ipAddress;
    deviceToken = sim.deviceToken;
  }
  const ipCheck = await checkOfficeIp(ipAddress);

  const tokenHash = sha256Hex(sessionToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          teamName: true,
          specialization: true,
          dailyCapacity: true,
          active: true,
        },
      },
    },
  });

  if (!session || !session.user.active || session.expiresAt < new Date()) {
    return null;
  }

  // Enforce 15-minute idle session timeout
  if (Date.now() - session.lastSeenAt.getTime() > IDLE_TIMEOUT_MS) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const deviceCheck = await checkDeviceToken(deviceToken, ipAddress);

  // Best effort heartbeat
  prisma.session
    .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
    .catch(() => {});

  return {
    sessionId: session.id,
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      teamName: session.user.teamName,
      specialization: session.user.specialization,
      dailyCapacity: session.user.dailyCapacity,
    },
    device: deviceCheck.device
      ? {
          id: deviceCheck.device.id,
          deviceCode: deviceCheck.device.deviceCode,
          label: deviceCheck.device.label,
          status: deviceCheck.device.status,
        }
      : null,
    ipAddress,
    matchedIpRule: ipCheck.matchedRule,
    deviceApproved: deviceCheck.approved,
  };
}

/**
 * Server Component guard: enforces office IP, approved device (with admin
 * office-only bootstrap for /admin/devices & /admin/security), session, and role.
 */
export async function requirePageAuth(options?: {
  minRole?: Role;
  allowAdminWithoutDevice?: boolean;
}): Promise<AuthContext> {
  const headerStore = await headers();
  const cookieStore = await cookies();
  let ipAddress = extractClientIp(headerStore);
  if (isDemoMode()) {
    const sim = await resolveDemoGateInputs(cookieStore.get(DEMO_SIM_COOKIE_NAME)?.value);
    ipAddress = sim.ipAddress;
  }
  const ipCheck = await checkOfficeIp(ipAddress);

  if (!ipCheck.allowed) {
    redirect(`/blocked?reason=IP_NOT_ALLOWED`);
  }

  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const allowBootstrap = Boolean(options?.allowAdminWithoutDevice && ctx.user.role === "ADMIN");
  if (!ctx.deviceApproved && !allowBootstrap) {
    redirect(`/blocked?reason=DEVICE_NOT_APPROVED`);
  }

  if (options?.minRole && !hasRoleLevel(ctx.user.role, options.minRole)) {
    redirect("/dashboard?error=forbidden");
  }

  return ctx;
}

/**
 * API Route guard: returns either { ok: true, ctx } or { ok: false, response }.
 * Performs full defense-in-depth verification independent of middleware.
 */
export async function requireApiAuth(
  request: Request,
  options?: {
    minRole?: Role;
    allowAdminWithoutDevice?: boolean;
  }
): Promise<{ ok: true; ctx: AuthContext } | { ok: false; response: NextResponse }> {
  const cookieStore = await cookies();
  let ipAddress = extractClientIp(request.headers);
  if (isDemoMode()) {
    const sim = await resolveDemoGateInputs(cookieStore.get(DEMO_SIM_COOKIE_NAME)?.value);
    ipAddress = sim.ipAddress;
  }
  const url = new URL(request.url);
  const ipCheck = await checkOfficeIp(ipAddress);

  if (!ipCheck.allowed) {
    const logged = await logBlockedAttempt({
      reason: "IP_NOT_ALLOWED",
      ipAddress,
      path: url.pathname,
      method: request.method,
      userAgent: request.headers.get("user-agent") ?? "",
      detail: "Blocked by API defense-in-depth IP allowlist check.",
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Access denied: IP address is not in the office allowlist.",
          reason: "IP_NOT_ALLOWED",
          ref: logged.id,
        },
        { status: 403 }
      ),
    };
  }

  const ctx = await getAuthContext();
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const allowBootstrap = Boolean(options?.allowAdminWithoutDevice && ctx.user.role === "ADMIN");
  if (!ctx.deviceApproved && !allowBootstrap) {
    const logged = await logBlockedAttempt({
      reason: ctx.device?.status === "REVOKED" ? "DEVICE_REVOKED" : ctx.device?.status === "PENDING" ? "DEVICE_PENDING" : "DEVICE_MISSING",
      ipAddress,
      path: url.pathname,
      method: request.method,
      userAgent: request.headers.get("user-agent") ?? "",
      userId: ctx.user.id,
      userEmail: ctx.user.email,
      deviceId: ctx.device?.id ?? null,
      detail: "Blocked by API defense-in-depth device token check.",
    });
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Access denied: this device is not approved by an administrator.",
          reason: "DEVICE_NOT_APPROVED",
          ref: logged.id,
        },
        { status: 403 }
      ),
    };
  }

  if (options?.minRole && !hasRoleLevel(ctx.user.role, options.minRole)) {
    await logBlockedAttempt({
      reason: "FORBIDDEN_ROLE",
      ipAddress,
      path: url.pathname,
      method: request.method,
      userAgent: request.headers.get("user-agent") ?? "",
      userId: ctx.user.id,
      userEmail: ctx.user.email,
      deviceId: ctx.device?.id ?? null,
      detail: `Role ${ctx.user.role} attempted ${options.minRole}-only endpoint.`,
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Insufficient permissions. Requires ${options.minRole}.` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, ctx };
}
