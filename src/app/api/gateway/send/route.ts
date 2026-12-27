import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { dispatchThroughGateway } from "@/lib/gateway";
import { prisma } from "@/lib/prisma";
import { canAccessStudent } from "@/lib/scope";

const sendSchema = z.object({
  studentId: z.string().min(4),
  channel: z.enum(["CALL", "WHATSAPP", "SMS", "EMAIL", "WEB_CHAT", "VIDEO", "WALK_IN"]),
  subject: z.string().max(160).optional(),
  body: z.string().min(2).max(2000),
  durationSeconds: z.number().int().min(1).max(14400).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  let parsed;
  try {
    parsed = sendSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide studentId, channel, and message body." },
      { status: 400 }
    );
  }

  // Scope check: counsellors own students only; team leads own team only
  if (ctx.user.role === "COUNSELLOR" || ctx.user.role === "TEAM_LEAD") {
    const s = await prisma.student.findUnique({
      where: { id: parsed.data.studentId },
      select: { assignedToId: true, assignedTo: { select: { teamName: true } } },
    });
    if (!s || !canAccessStudent(ctx, s)) {
      return NextResponse.json(
        { error: "Access denied: student is outside your authorized scope." },
        { status: 403 }
      );
    }
  }

  try {
    const result = await dispatchThroughGateway({
      studentId: parsed.data.studentId,
      channel: parsed.data.channel,
      subject: parsed.data.subject,
      body: parsed.data.body,
      durationSeconds: parsed.data.durationSeconds,
      actor: {
        id: ctx.user.id,
        email: ctx.user.email,
        role: ctx.user.role,
        name: ctx.user.name,
      },
      deviceId: ctx.device?.id ?? null,
      deviceLabel: ctx.device?.label ?? null,
      ipAddress: ctx.ipAddress,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "GATEWAY_ERROR";
    if (msg === "STUDENT_NOT_FOUND") {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }
    if (msg === "CONSENT_WITHDRAWN") {
      return NextResponse.json(
        {
          error:
            "Blocked by DPDP Act policy: this student has opted out or requested erasure.",
        },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: "Gateway dispatch failed." }, { status: 500 });
  }
}
