import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import {
  DEVICE_CLAIM_COOKIE_NAME,
  DEVICE_COOKIE_NAME,
  checkDeviceToken,
  checkOfficeIp,
} from "@/lib/security-gate";

export async function GET(request: Request) {
  const ipAddress = extractClientIp(request.headers);
  const ipCheck = await checkOfficeIp(ipAddress);
  const cookieStore = await cookies();

  const deviceToken = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
  const activeCheck = await checkDeviceToken(deviceToken, ipAddress);
  if (activeCheck.approved && activeCheck.device) {
    return NextResponse.json({
      ipAddress,
      ipAllowed: ipCheck.allowed,
      matchedRule: ipCheck.matchedRule,
      state: "APPROVED",
      device: activeCheck.device,
    });
  }

  const claimToken = cookieStore.get(DEVICE_CLAIM_COOKIE_NAME)?.value;
  if (claimToken) {
    const pendingDevice = await prisma.deviceRegistration.findUnique({
      where: { claimTokenHash: sha256Hex(claimToken) },
      select: {
        id: true,
        deviceCode: true,
        label: true,
        status: true,
        registeredIp: true,
        approvedAt: true,
        revokedAt: true,
        revokeReason: true,
        createdAt: true,
      },
    });
    if (pendingDevice) {
      return NextResponse.json({
        ipAddress,
        ipAllowed: ipCheck.allowed,
        matchedRule: ipCheck.matchedRule,
        state: pendingDevice.status === "APPROVED" ? "READY_TO_CLAIM" : pendingDevice.status,
        device: pendingDevice,
      });
    }
  }

  return NextResponse.json({
    ipAddress,
    ipAllowed: ipCheck.allowed,
    matchedRule: ipCheck.matchedRule,
    state: "UNREGISTERED",
    device: null,
  });
}
