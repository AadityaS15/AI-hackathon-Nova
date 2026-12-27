import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { canAccessStudent, followUpScopeWhere } from "@/lib/scope";

const createSchema = z.object({
  studentId: z.string().min(4),
  title: z.string().min(3).max(160),
  channel: z.enum(["CALL", "WHATSAPP", "SMS", "EMAIL", "WEB_CHAT", "VIDEO", "WALK_IN"]),
  dueAt: z.string().datetime(),
});

const patchSchema = z.object({
  id: z.string().min(4),
  completed: z.boolean(),
});

export async function GET(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const where = followUpScopeWhere(ctx);
  const tasks = await prisma.followUpTask.findMany({
    where,
    orderBy: [{ completed: "asc" }, { dueAt: "asc" }],
    take: 25,
    include: {
      student: {
        select: { id: true, studentCode: true, fullName: true, stage: true, phoneMasked: true },
      },
      assignedTo: { select: { name: true } },
    },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "FOLLOWUP_LIST",
    entityType: "FollowUpTask",
    metadata: { returned: tasks.length },
  });

  return NextResponse.json({ tasks });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid follow-up payload." }, { status: 400 });
  }

  const student = await prisma.student.findUnique({
    where: { id: parsed.data.studentId },
    select: { id: true, assignedToId: true, assignedTo: { select: { teamName: true } } },
  });
  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }
  if (!canAccessStudent(ctx, student)) {
    return NextResponse.json(
      { error: "Access denied: student is outside your authorized scope." },
      { status: 403 }
    );
  }

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.followUpTask.create({
      data: {
        studentId: parsed.data.studentId,
        assignedToId: ctx.user.id,
        title: parsed.data.title.trim(),
        channel: parsed.data.channel,
        dueAt: new Date(parsed.data.dueAt),
      },
    });
    await tx.student.update({
      where: { id: parsed.data.studentId },
      data: { nextFollowUpAt: new Date(parsed.data.dueAt) },
    });
    return created;
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "FOLLOWUP_CREATE",
    entityType: "FollowUpTask",
    entityId: task.id,
    metadata: { studentId: parsed.data.studentId, channel: parsed.data.channel },
  });

  return NextResponse.json({ ok: true, task }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = patchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid follow-up update." }, { status: 400 });
  }

  const existing = await prisma.followUpTask.findUnique({
    where: { id: parsed.data.id },
    select: {
      id: true,
      assignedToId: true,
      student: { select: { assignedToId: true, assignedTo: { select: { teamName: true } } } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Follow-up task not found." }, { status: 404 });
  }
  if (!canAccessStudent(ctx, existing.student) && existing.assignedToId !== ctx.user.id) {
    return NextResponse.json(
      { error: "Access denied: follow-up is outside your authorized scope." },
      { status: 403 }
    );
  }

  const task = await prisma.followUpTask.update({
    where: { id: parsed.data.id },
    data: {
      completed: parsed.data.completed,
      completedAt: parsed.data.completed ? new Date() : null,
    },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "FOLLOWUP_COMPLETE",
    entityType: "FollowUpTask",
    entityId: task.id,
    metadata: { completed: task.completed },
  });

  return NextResponse.json({ ok: true, task });
}
