import "server-only";
import { prisma } from "./prisma";
import { sha256Hex } from "./crypto";
import { getBootstrapIps, ipMatchesCidr, normalizeIp } from "./ip";
import { appendAuditLog } from "./audit";
import { verifyDemoDeviceToken } from "./demo-mode";

export const DEVICE_COOKIE_NAME = "educrm_device";
export const DEVICE_CLAIM_COOKIE_NAME = "educrm_device_claim";
export const SESSION_COOKIE_NAME = "educrm_session";

export interface IpCheckResult {
  allowed: boolean;
  matchedRule: string | null;
  source: "ALLOWLIST" | "BOOTSTRAP" | "DENIED";
}

export async function checkOfficeIp(rawIp: string): Promise<IpCheckResult> {
  const ip = normalizeIp(rawIp);

  // Check admin-editable DB allowlist first
  const rules = await prisma.officeIpAllowlist.findMany({
    where: { active: true },
    select: { cidr: true, label: true },
  });

  for (const rule of rules) {
    if (ipMatchesCidr(ip, rule.cidr)) {
      return { allowed: true, matchedRule: `${rule.label} (${rule.cidr})`, source: "ALLOWLIST" };
    }
  }

  // Fallback only to explicit env bootstrap IPs (empty in production)
  const bootstrap = getBootstrapIps();
  for (const rule of bootstrap) {
    if (ipMatchesCidr(ip, rule)) {
      return { allowed: true, matchedRule: `Bootstrap (${rule})`, source: "BOOTSTRAP" };
    }
  }

  return { allowed: false, matchedRule: null, source: "DENIED" };
}

export type DeviceCheckReason =
  | "OK"
  | "DEVICE_MISSING"
  | "DEVICE_INVALID"
  | "DEVICE_PENDING"
  | "DEVICE_REVOKED";

export interface DeviceCheckResult {
  approved: boolean;
  reason: DeviceCheckReason;
  device: {
    id: string;
    deviceCode: string;
    label: string;
    status: string;
    lastIp: string;
  } | null;
}

export async function checkDeviceToken(
  token: string | null | undefined,
  currentIp?: string
): Promise<DeviceCheckResult> {
  if (!token || token.trim().length < 16) {
    return { approved: false, reason: "DEVICE_MISSING", device: null };
  }

  // Strictly active only when DEMO_MODE === "true": signed simulated device token passes through
  // the exact same verification interface without weakening production token verification.
  if (await verifyDemoDeviceToken(token.trim())) {
    const existingApproved = await prisma.deviceRegistration.findFirst({
      where: { status: "APPROVED" },
      select: { id: true, deviceCode: true, label: true, status: true, lastIp: true },
    });
    return {
      approved: true,
      reason: "OK",
      device: existingApproved ?? {
        id: "demo-simulated-device",
        deviceCode: "DEV-DEMO-SIM",
        label: "Simulated Office Desk",
        status: "APPROVED",
        lastIp: currentIp ? normalizeIp(currentIp) : "127.0.0.1",
      },
    };
  }

  const tokenHash = sha256Hex(token.trim());
  const device = await prisma.deviceRegistration.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      deviceCode: true,
      label: true,
      status: true,
      lastIp: true,
    },
  });

  if (!device) {
    return { approved: false, reason: "DEVICE_INVALID", device: null };
  }

  if (device.status === "PENDING") {
    return { approved: false, reason: "DEVICE_PENDING", device };
  }

  if (device.status === "REVOKED") {
    return { approved: false, reason: "DEVICE_REVOKED", device };
  }

  if (currentIp) {
    // Best-effort heartbeat update without blocking hot path
    prisma.deviceRegistration
      .update({
        where: { id: device.id },
        data: { lastIp: normalizeIp(currentIp), lastSeenAt: new Date() },
      })
      .catch(() => {});
  }

  return { approved: true, reason: "OK", device };
}

export async function logBlockedAttempt(params: {
  reason: string;
  ipAddress: string;
  path: string;
  method: string;
  userAgent?: string;
  userId?: string | null;
  userEmail?: string | null;
  deviceId?: string | null;
  detail?: string;
}) {
  const ip = normalizeIp(params.ipAddress);
  const record = await prisma.blockedAttemptLog.create({
    data: {
      reason: params.reason,
      ipAddress: ip,
      path: params.path.slice(0, 300),
      method: params.method.slice(0, 12),
      userAgent: (params.userAgent ?? "").slice(0, 300),
      userId: params.userId ?? null,
      userEmail: params.userEmail ?? null,
      deviceId: params.deviceId ?? null,
      detail: (params.detail ?? "").slice(0, 500),
    },
  });

  // Also record in the tamper-evident hash chain
  await appendAuditLog({
    actorId: params.userId ?? null,
    actorEmail: params.userEmail ?? "anonymous",
    actorRole: "BLOCKED",
    deviceId: params.deviceId ?? null,
    ipAddress: ip,
    action: params.reason.startsWith("IP_") ? "BLOCKED_IP" : "BLOCKED_DEVICE",
    entityType: "Security",
    entityId: record.id,
    metadata: {
      reason: params.reason,
      path: params.path,
      method: params.method,
      detail: params.detail ?? "",
    },
  }).catch(() => {});

  return record;
}
