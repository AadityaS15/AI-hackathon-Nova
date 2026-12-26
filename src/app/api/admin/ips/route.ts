import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { isValidCidrOrIp } from "@/lib/ip";
import { appendAuditLog } from "@/lib/audit";

import { isDemoMode } from "@/lib/demo-mode";

const createIpSchema = z.object({
  cidr: z.string().min(3).max(64),
  label: z.string().min(2).max(80),
  description: z.string().max(200).optional(),
});

const patchIpSchema = z.object({
  id: z.string().min(4),
  active: z.boolean().optional(),
  label: z.string().min(2).max(80).optional(),
  description: z.string().max(200).optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;

  const rules = await prisma.officeIpAllowlist.findMany({
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    include: {
      createdBy: { select: { name: true, email: true } },
    },
  });

  return NextResponse.json({
    rules,
    currentIp: auth.ctx.ipAddress,
    matchedIpRule: auth.ctx.matchedIpRule,
  });
}

export async function POST(request: Request) {
  if (isDemoMode()) {
    return NextResponse.json({ error: "disabled in public demo" }, { status: 403 });
  }
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = createIpSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success || !isValidCidrOrIp(parsed.data.cidr)) {
    return NextResponse.json(
      { error: "Provide a valid IPv4/IPv6 address or CIDR block (e.g. 203.0.113.10 or 10.10.0.0/16)." },
      { status: 400 }
    );
  }

  const cidr = parsed.data.cidr.trim();
  const existing = await prisma.officeIpAllowlist.findUnique({ where: { cidr } });
  if (existing) {
    return NextResponse.json({ error: "That IP/CIDR entry already exists." }, { status: 409 });
  }

  const rule = await prisma.officeIpAllowlist.create({
    data: {
      cidr,
      label: parsed.data.label.trim(),
      description: parsed.data.description?.trim() ?? "",
      active: true,
      createdById: ctx.user.id,
    },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "IP_ALLOWLIST_ADD",
    entityType: "IpAllowlist",
    entityId: rule.id,
    metadata: { cidr: rule.cidr, label: rule.label },
  });

  return NextResponse.json({ ok: true, rule }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (isDemoMode()) {
    return NextResponse.json({ error: "disabled in public demo" }, { status: 403 });
  }
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = patchIpSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const rule = await prisma.officeIpAllowlist.update({
    where: { id: parsed.data.id },
    data: {
      ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
      ...(parsed.data.label ? { label: parsed.data.label.trim() } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description.trim() } : {}),
    },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "IP_ALLOWLIST_TOGGLE",
    entityType: "IpAllowlist",
    entityId: rule.id,
    metadata: { cidr: rule.cidr, active: rule.active },
  });

  return NextResponse.json({ ok: true, rule });
}

export async function DELETE(request: Request) {
  if (isDemoMode()) {
    return NextResponse.json({ error: "disabled in public demo" }, { status: 403 });
  }
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing allowlist id." }, { status: 400 });
  }

  const deleted = await prisma.officeIpAllowlist.delete({ where: { id } });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "IP_ALLOWLIST_DELETE",
    entityType: "IpAllowlist",
    entityId: deleted.id,
    metadata: { cidr: deleted.cidr, label: deleted.label },
  });

  return NextResponse.json({ ok: true });
}
