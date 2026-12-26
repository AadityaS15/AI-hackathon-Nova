import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/crypto";
import { verifyInternalGatePayload } from "@/lib/edge-crypto";
import { checkDeviceToken, checkOfficeIp, logBlockedAttempt } from "@/lib/security-gate";

export async function POST(request: Request) {
  const sig = request.headers.get("x-educrm-internal-sig") ?? "";
  let body: {
    ipAddress?: string;
    path?: string;
    method?: string;
    userAgent?: string;
    deviceToken?: string;
    sessionToken?: string;
    officeOnlyAllowed?: boolean;
    isApi?: boolean;
    forceReason?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const ipAddress = body.ipAddress ?? "0.0.0.0";
  const path = body.path ?? "/";
  const method = body.method ?? "GET";
  const signedPayload = body.forceReason
    ? `${ipAddress}|${path}|${method}|${body.forceReason}`
    : `${ipAddress}|${path}|${method}`;

  const validSig = await verifyInternalGatePayload(signedPayload, sig);
  if (!validSig) {
    return NextResponse.json({ error: "Forbidden internal endpoint" }, { status: 403 });
  }

  // Explicitly logged export attempt
  if (body.forceReason === "EXPORT_ATTEMPT") {
    const logged = await logBlockedAttempt({
      reason: "EXPORT_ATTEMPT",
      ipAddress,
      path,
      method,
      userAgent: body.userAgent ?? "",
      detail: "Blocked attempt to access a prohibited bulk export or download endpoint.",
    });
    return NextResponse.json({
      allow: false,
      reason: "EXPORT_ATTEMPT",
      logId: logged.id,
      ipAllowed: false,
      deviceApproved: false,
    });
  }

  // 1. Check office IP allowlist (admin-editable in Postgres)
  const ipCheck = await checkOfficeIp(ipAddress);
  if (!ipCheck.allowed) {
    // Avoid flooding logs on browser favicon/RSC prefetches, still log page & API hits
    const logged = await logBlockedAttempt({
      reason: "IP_NOT_ALLOWED",
      ipAddress,
      path,
      method,
      userAgent: body.userAgent ?? "",
      detail: `IP ${ipAddress} is not present in the active office IP allowlist.`,
    });
    return NextResponse.json({
      allow: false,
      reason: "IP_NOT_ALLOWED",
      logId: logged.id,
      ipAllowed: false,
      deviceApproved: false,
    });
  }

  // 2. Check approved device httpOnly cookie token (stored SHA-256 hashed in Postgres)
  const deviceCheck = await checkDeviceToken(body.deviceToken, ipAddress);

  if (deviceCheck.approved && deviceCheck.device) {
    return NextResponse.json({
      allow: true,
      ipAllowed: true,
      deviceApproved: true,
      deviceCode: deviceCheck.device.deviceCode,
      matchedRule: ipCheck.matchedRule,
    });
  }

  // 3. Inside office network, allow device registration & admin bootstrap endpoints
  if (body.officeOnlyAllowed) {
    // If calling admin device/IP endpoints without an approved device, require session later in route handler
    return NextResponse.json({
      allow: true,
      ipAllowed: true,
      deviceApproved: false,
      matchedRule: ipCheck.matchedRule,
    });
  }

  // 4. Optional check if session belongs to an ADMIN on office network accessing non-student routes?
  // NO: strict rule — ALL student data routes require BOTH office IP AND approved device token.
  let userId: string | null = null;
  let userEmail: string | null = null;
  if (body.sessionToken) {
    const sess = await prisma.session.findUnique({
      where: { tokenHash: sha256Hex(body.sessionToken) },
      select: { userId: true, user: { select: { email: true } } },
    });
    if (sess) {
      userId = sess.userId;
      userEmail = sess.user.email;
    }
  }

  const logged = await logBlockedAttempt({
    reason: deviceCheck.reason,
    ipAddress,
    path,
    method,
    userAgent: body.userAgent ?? "",
    userId,
    userEmail,
    deviceId: deviceCheck.device?.id ?? null,
    detail:
      deviceCheck.reason === "DEVICE_MISSING"
        ? "No device token cookie presented from office network."
        : deviceCheck.reason === "DEVICE_PENDING"
          ? `Device ${deviceCheck.device?.deviceCode} is awaiting admin approval.`
          : deviceCheck.reason === "DEVICE_REVOKED"
            ? `Device ${deviceCheck.device?.deviceCode} has been revoked by an administrator.`
            : "Presented device token hash did not match any registered device.",
  });

  return NextResponse.json({
    allow: false,
    reason: deviceCheck.reason,
    logId: logged.id,
    ipAllowed: true,
    deviceApproved: false,
    matchedRule: ipCheck.matchedRule,
  });
}
