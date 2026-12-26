import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import {
  DEVICE_CLAIM_COOKIE_NAME,
  checkOfficeIp,
  logBlockedAttempt,
} from "@/lib/security-gate";
import { setDeviceCookie, shouldUseSecureCookie } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

/**
 * Exchanges an httpOnly pending claim cookie for a real httpOnly device token
 * ONLY after an administrator has approved the device from inside the office network.
 * The real token is stored SHA-256 hashed server-side; the claim token is consumed once.
 */
export async function POST(request: Request) {
  const ipAddress = extractClientIp(request.headers);
  const ipCheck = await checkOfficeIp(ipAddress);
  if (!ipCheck.allowed) {
    await logBlockedAttempt({
      reason: "IP_NOT_ALLOWED",
      ipAddress,
      path: "/api/devices/claim",
      method: "POST",
      detail: "Blocked device token claim outside office allowlist.",
    });
    return NextResponse.json(
      { error: "Device token can only be claimed from inside the office network." },
      { status: 403 }
    );
  }

  const cookieStore = await cookies();
  const claimToken = cookieStore.get(DEVICE_CLAIM_COOKIE_NAME)?.value;
  if (!claimToken) {
    return NextResponse.json({ error: "No pending device claim found in this browser." }, { status: 400 });
  }

  const claimHash = sha256Hex(claimToken);
  const device = await prisma.deviceRegistration.findUnique({
    where: { claimTokenHash: claimHash },
  });

  if (!device) {
    return NextResponse.json({ error: "Pending device registration not found." }, { status: 404 });
  }

  if (device.status !== "APPROVED") {
    return NextResponse.json(
      { error: `Device status is ${device.status}. Administrator approval is required first.` },
      { status: 409 }
    );
  }

  const rawDeviceToken = generateOpaqueToken(40);
  const tokenHash = sha256Hex(rawDeviceToken);

  await prisma.deviceRegistration.update({
    where: { id: device.id },
    data: {
      tokenHash,
      claimTokenHash: null, // Single-use claim consumed
      lastIp: ipAddress,
      lastSeenAt: new Date(),
    },
  });

  await appendAuditLog({
    actorEmail: device.requestedByEmail,
    actorRole: "DEVICE_CLAIM",
    deviceId: device.id,
    deviceLabel: device.label,
    ipAddress,
    action: "DEVICE_TOKEN_ISSUED",
    entityType: "Device",
    entityId: device.id,
    metadata: {
      deviceCode: device.deviceCode,
      tokenStoredHashed: true,
    },
  });

  const response = NextResponse.json({
    ok: true,
    device: {
      id: device.id,
      deviceCode: device.deviceCode,
      label: device.label,
      status: device.status,
    },
  });
  setDeviceCookie(response, rawDeviceToken);
  // Clear consumed claim cookie
  response.cookies.set({
    name: DEVICE_CLAIM_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
