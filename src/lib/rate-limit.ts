import "server-only";
import { prisma } from "./prisma";
import { appendAuditLog } from "./audit";

const DEFAULT_PER_MIN = 20;
const DEFAULT_PER_HOUR = 120;

export function getViewRateLimits() {
  return {
    perMinute: Math.max(
      1,
      Number.parseInt(process.env.VIEW_RATE_LIMIT_PER_MINUTE ?? String(DEFAULT_PER_MIN), 10) ||
        DEFAULT_PER_MIN
    ),
    perHour: Math.max(
      10,
      Number.parseInt(process.env.VIEW_RATE_LIMIT_PER_HOUR ?? String(DEFAULT_PER_HOUR), 10) ||
        DEFAULT_PER_HOUR
    ),
  };
}

export interface RateCheckResult {
  allowed: boolean;
  windowType: "MINUTE" | "HOUR" | null;
  count: number;
  limit: number;
  minuteCount: number;
  hourCount: number;
}

/**
 * Checks per-user student view velocity against minute & hour caps.
 * Flags anomalies in RateLimitEvent, BlockedAttemptLog, and the append-only AuditLog.
 */
export async function checkAndFlagViewRate(params: {
  userId: string;
  userEmail: string;
  userRole: string;
  deviceId: string | null;
  deviceLabel: string | null;
  ipAddress: string;
  action: "STUDENT_VIEW" | "STUDENT_LIST";
  path: string;
}): Promise<RateCheckResult> {
  const limits = getViewRateLimits();
  const now = Date.now();
  const oneMinAgo = new Date(now - 60_000);
  const oneHourAgo = new Date(now - 3_600_000);

  const [minuteCount, hourCount] = await Promise.all([
    prisma.auditLog.count({
      where: {
        actorId: params.userId,
        action: params.action,
        createdAt: { gte: oneMinAgo },
      },
    }),
    prisma.auditLog.count({
      where: {
        actorId: params.userId,
        action: params.action,
        createdAt: { gte: oneHourAgo },
      },
    }),
  ]);

  const minCap = params.action === "STUDENT_LIST" ? limits.perMinute * 2 : limits.perMinute;
  const hourCap = params.action === "STUDENT_LIST" ? limits.perHour * 2 : limits.perHour;

  let exceededWindow: "MINUTE" | "HOUR" | null = null;
  let exceededCount = 0;
  let exceededLimit = 0;

  if (minuteCount >= minCap) {
    exceededWindow = "MINUTE";
    exceededCount = minuteCount + 1;
    exceededLimit = minCap;
  } else if (hourCount >= hourCap) {
    exceededWindow = "HOUR";
    exceededCount = hourCount + 1;
    exceededLimit = hourCap;
  }

  if (exceededWindow) {
    await Promise.all([
      prisma.rateLimitEvent.create({
        data: {
          userId: params.userId,
          action: params.action,
          windowType: exceededWindow,
          count: exceededCount,
          limitValue: exceededLimit,
          ipAddress: params.ipAddress,
          deviceId: params.deviceId,
          flagged: true,
        },
      }),
      prisma.blockedAttemptLog.create({
        data: {
          reason: "RATE_LIMIT_EXCEEDED",
          ipAddress: params.ipAddress,
          path: params.path,
          method: "GET",
          userId: params.userId,
          userEmail: params.userEmail,
          deviceId: params.deviceId,
          detail: `${params.action} rate cap hit (${exceededCount}/${exceededLimit} per ${exceededWindow.toLowerCase()})`,
        },
      }),
      appendAuditLog({
        actorId: params.userId,
        actorEmail: params.userEmail,
        actorRole: params.userRole,
        deviceId: params.deviceId,
        deviceLabel: params.deviceLabel,
        ipAddress: params.ipAddress,
        action: "RATE_LIMIT_FLAG",
        entityType: "Security",
        entityId: params.userId,
        metadata: {
          targetAction: params.action,
          window: exceededWindow,
          count: exceededCount,
          limit: exceededLimit,
          path: params.path,
        },
      }),
    ]);

    return {
      allowed: false,
      windowType: exceededWindow,
      count: exceededCount,
      limit: exceededLimit,
      minuteCount,
      hourCount,
    };
  }

  return {
    allowed: true,
    windowType: null,
    count: minuteCount + 1,
    limit: minCap,
    minuteCount,
    hourCount,
  };
}
