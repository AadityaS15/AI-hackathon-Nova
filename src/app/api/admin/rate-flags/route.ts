import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

const resolveSchema = z.object({ id: z.string().min(4) });

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "TEAM_LEAD", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;

  const events = await prisma.rateLimitEvent.findMany({
    orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
    take: 25,
    include: {
      user: { select: { name: true, email: true, role: true } },
      resolvedBy: { select: { name: true } },
    },
  });

  return NextResponse.json({ events });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = resolveSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event id." }, { status: 400 });
  }

  const event = await prisma.rateLimitEvent.update({
    where: { id: parsed.data.id },
    data: { resolved: true, resolvedById: ctx.user.id, resolvedAt: new Date() },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "RATE_FLAG_RESOLVED",
    entityType: "RateLimitEvent",
    entityId: event.id,
  });

  return NextResponse.json({ ok: true, event });
}
