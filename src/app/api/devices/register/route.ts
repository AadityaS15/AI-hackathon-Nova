import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import {
  DEVICE_CLAIM_COOKIE_NAME,
  checkOfficeIp,
  logBlockedAttempt,
} from "@/lib/security-gate";
import { shouldUseSecureCookie } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

const registerSchema = z.object({
  label: z.string().min(3).max(80),
  hostname: z.string().min(2).max(80).optional(),
  requestedByEmail: z.string().email(),
});

export async function POST(request: Request) {
  const ipAddress = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "";

  // Device registration is STRICTLY permitted only from inside the office IP allowlist
  const ipCheck = await checkOfficeIp(ipAddress);
  if (!ipCheck.allowed) {
    const logged = await logBlockedAttempt({
      reason: "IP_NOT_ALLOWED",
      ipAddress,
      path: "/api/devices/register",
      method: "POST",
      userAgent,
      detail: "Blocked device registration request originating outside office IP allowlist.",
    });
    return NextResponse.json(
      {
        error: "Device registration is only permitted from inside the office network.",
        ref: logged.id,
      },
      { status: 403 }
    );
  }

  let parsed;
  try {
    parsed = registerSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a device label (min 3 chars) and valid staff email." },
      { status: 400 }
    );
  }

  const email = parsed.data.requestedByEmail.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });

  // Issue a short-lived pending claim token (httpOnly, stored SHA-256 hashed server-side).
  // The REAL device token is NOT created until an ADMIN explicitly approves this request.
  const claimToken = generateOpaqueToken(32);
  const claimTokenHash = sha256Hex(claimToken);
  const codeSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const deviceCode = `DEV-${codeSuffix}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
  const fingerprintHash = sha256Hex(`${userAgent}|${ipAddress}|${parsed.data.hostname ?? ""}`);

  const device = await prisma.deviceRegistration.create({
    data: {
      deviceCode,
      label: parsed.data.label.trim(),
      hostname: (parsed.data.hostname?.trim() || "Office Browser Workstation").slice(0, 80),
      userAgent: userAgent.slice(0, 300),
      fingerprintHash,
      claimTokenHash,
      status: "PENDING",
      requestedByEmail: email,
      requestedById: user?.id ?? null,
      registeredIp: ipAddress,
      lastIp: ipAddress,
    },
    select: {
      id: true,
      deviceCode: true,
      label: true,
      status: true,
      registeredIp: true,
      createdAt: true,
    },
  });

  await appendAuditLog({
    actorId: user?.id ?? null,
    actorEmail: email,
    actorRole: user?.role ?? "STAFF_REQUESTER",
    deviceId: device.id,
    deviceLabel: device.label,
    ipAddress,
    action: "DEVICE_REGISTER",
    entityType: "Device",
    entityId: device.id,
    metadata: {
      deviceCode: device.deviceCode,
      label: device.label,
      matchedIpRule: ipCheck.matchedRule,
    },
  });

  const response = NextResponse.json({ ok: true, device }, { status: 201 });
  response.cookies.set({
    name: DEVICE_CLAIM_COOKIE_NAME,
    value: claimToken,
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    expires: new Date(Date.now() + 7 * 24 * 3_600_000),
  });
  return response;
}
