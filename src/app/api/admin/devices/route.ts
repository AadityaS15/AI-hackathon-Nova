import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { isDemoMode } from "@/lib/demo-mode";

const actionSchema = z.object({
  id: z.string().min(4),
  action: z.enum(["APPROVE", "REVOKE"]),
  reason: z.string().max(200).optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;

  const devices = await prisma.deviceRegistration.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      deviceCode: true,
      label: true,
      hostname: true,
      userAgent: true,
      status: true,
      requestedByEmail: true,
      registeredIp: true,
      lastIp: true,
      approvedAt: true,
      revokedAt: true,
      revokeReason: true,
      lastSeenAt: true,
      createdAt: true,
      // Explicitly never return tokenHash or claimTokenHash
      requestedBy: { select: { name: true, role: true } },
      approvedBy: { select: { name: true, email: true } },
    },
  });

  return NextResponse.json({ devices });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = actionSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid device action payload." }, { status: 400 });
  }

  const existing = await prisma.deviceRegistration.findUnique({
    where: { id: parsed.data.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Device registration not found." }, { status: 404 });
  }

  if (parsed.data.action === "APPROVE") {
    const updated = await prisma.deviceRegistration.update({
      where: { id: existing.id },
      data: {
        status: "APPROVED",
        approvedById: ctx.user.id,
        approvedAt: new Date(),
        revokedAt: null,
        revokeReason: null,
      },
      select: { id: true, deviceCode: true, label: true, status: true, approvedAt: true },
    });

    await appendAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      deviceId: ctx.device?.id ?? null,
      deviceLabel: ctx.device?.label ?? null,
      ipAddress: ctx.ipAddress,
      action: "DEVICE_APPROVE",
      entityType: "Device",
      entityId: updated.id,
      metadata: {
        deviceCode: updated.deviceCode,
        label: updated.label,
        requestedByEmail: existing.requestedByEmail,
      },
    });

    return NextResponse.json({ ok: true, device: updated });
  }

  // REVOKE: immediately invalidates active tokenHash and wipes sessions bound to this device
  if (isDemoMode()) {
    return NextResponse.json({ error: "disabled in public demo" }, { status: 403 });
  }
  const updated = await prisma.$transaction(async (tx) => {
    await tx.session.deleteMany({ where: { deviceId: existing.id } });
    return tx.deviceRegistration.update({
      where: { id: existing.id },
      data: {
        status: "REVOKED",
        tokenHash: null,
        claimTokenHash: null,
        revokedAt: new Date(),
        revokeReason: parsed.data.reason?.trim() || "Revoked by administrator",
      },
      select: { id: true, deviceCode: true, label: true, status: true, revokedAt: true },
    });
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "DEVICE_REVOKE",
    entityType: "Device",
    entityId: updated.id,
    metadata: {
      deviceCode: updated.deviceCode,
      reason: parsed.data.reason?.trim() || "Revoked by administrator",
    },
  });

  return NextResponse.json({ ok: true, device: updated });
}
