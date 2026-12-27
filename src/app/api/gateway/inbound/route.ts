import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { scrubPII } from "@/lib/crypto";
import { appendAuditLog } from "@/lib/audit";
import { canAccessStudent } from "@/lib/scope";

const inboundSchema = z.object({
  studentId: z.string().min(4),
  channel: z.enum(["CALL", "WHATSAPP", "SMS", "EMAIL", "WEB_CHAT", "VIDEO", "WALK_IN"]),
  subject: z.string().max(160).optional(),
  body: z.string().min(2).max(2000),
  durationSeconds: z.number().int().min(0).max(14400).optional(),
});

/**
 * Simulates an inbound omnichannel event (WhatsApp reply, missed call, web chat,
 * SMS, email, video request, or walk-in) landing on a single unified student timeline.
 */
export async function POST(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  let parsed;
  try {
    parsed = inboundSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid inbound payload." }, { status: 400 });
  }

  const student = await prisma.student.findUnique({
    where: { id: parsed.data.studentId },
    select: {
      id: true,
      studentCode: true,
      phoneMasked: true,
      emailMasked: true,
      assignedToId: true,
      assignedTo: { select: { teamName: true } },
    },
  });
  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  if (!canAccessStudent(ctx, student)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const maskedTarget =
    parsed.data.channel === "EMAIL" ? student.emailMasked : student.phoneMasked;
  const safeBody = scrubPII(parsed.data.body);
  const providerRef = `inb-${parsed.data.channel.toLowerCase()}-${Date.now().toString(36)}`;

  const interaction = await prisma.interaction.create({
    data: {
      studentId: student.id,
      actorId: ctx.user.id,
      channel: parsed.data.channel,
      direction: "INBOUND",
      subject: parsed.data.subject ? scrubPII(parsed.data.subject) : null,
      summary: `Inbound ${parsed.data.channel.replace("_", " ")} via unified gateway`,
      body: safeBody,
      status: parsed.data.channel === "CALL" ? "MISSED" : "DELIVERED",
      durationSeconds: parsed.data.durationSeconds ?? null,
      providerRef,
      maskedTarget,
      metadata: {
        simulatedInbound: true,
        gateway: "EduCRM Unified Webhook v1",
      },
    },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "GATEWAY_INBOUND",
    entityType: "Interaction",
    entityId: interaction.id,
    metadata: {
      studentCode: student.studentCode,
      channel: parsed.data.channel,
      maskedTarget,
      providerRef,
    },
  });

  return NextResponse.json({ ok: true, interaction }, { status: 201 });
}
