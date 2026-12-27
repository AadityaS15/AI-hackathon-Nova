import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { STUDENT_SAFE_SELECT } from "@/lib/student-projection";
import { scrubPII } from "@/lib/crypto";
import { appendAuditLog } from "@/lib/audit";
import { canAccessStudent } from "@/lib/scope";
import { checkAndFlagViewRate } from "@/lib/rate-limit";
import { hasRoleLevel } from "@/lib/utils";

const patchStudentSchema = z.object({
  stage: z.enum(["NEW", "CONTACTED", "COUNSELLING", "APPLIED", "OFFERED", "ENROLLED", "LOST"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  notes: z.string().max(2000).optional(),
  assignedToId: z.string().nullable().optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  consentStatus: z.enum(["GRANTED", "PENDING", "OPTED_OUT", "ERASURE_REQUESTED"]).optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;
  const { id } = await params;

  // Enforce per-user student view rate limit and flag anomalies
  const rate = await checkAndFlagViewRate({
    userId: ctx.user.id,
    userEmail: ctx.user.email,
    userRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_VIEW",
    path: `/api/students/${id}`,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Student view cap reached (${rate.count}/${rate.limit} per ${rate.windowType?.toLowerCase()}). Event flagged in Security Console.`,
        rateLimited: true,
      },
      { status: 429 }
    );
  }

  const student = await prisma.student.findUnique({
    where: { id },
    select: {
      ...STUDENT_SAFE_SELECT,
      interactions: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          channel: true,
          direction: true,
          subject: true,
          summary: true,
          body: true,
          status: true,
          durationSeconds: true,
          providerRef: true,
          maskedTarget: true,
          metadata: true,
          createdAt: true,
          actor: { select: { id: true, name: true, role: true } },
        },
      },
      followUps: {
        orderBy: { dueAt: "asc" },
        select: {
          id: true,
          title: true,
          channel: true,
          dueAt: true,
          completed: true,
          completedAt: true,
          assignedTo: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!student) {
    return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  }

  // Server-side scoping: counsellors own students only; team leads own team only
  if (!canAccessStudent(ctx, student)) {
    return NextResponse.json(
      { error: "Access denied: this student is outside your authorized scope." },
      { status: 403 }
    );
  }

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_VIEW",
    entityType: "Student",
    entityId: student.id,
    metadata: {
      studentCode: student.studentCode,
      stage: student.stage,
      piiExposure: "MASKED_ONLY",
    },
  });

  return NextResponse.json({
    student,
    rateStatus: {
      minuteCount: rate.minuteCount + 1,
      limit: rate.limit,
    },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;
  const { id } = await params;

  let parsed;
  try {
    parsed = patchStudentSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const existing = await prisma.student.findUnique({
    where: { id },
    select: {
      id: true,
      studentCode: true,
      stage: true,
      assignedToId: true,
      assignedTo: { select: { teamName: true } },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Student record not found." }, { status: 404 });
  }

  if (!canAccessStudent(ctx, existing)) {
    return NextResponse.json({ error: "Access denied for this student." }, { status: 403 });
  }

  const data = parsed.data;
  if (data.assignedToId !== undefined && !hasRoleLevel(ctx.user.role, "TEAM_LEAD")) {
    return NextResponse.json(
      { error: "Only Team Leads, Managers, or Admins can reassign students." },
      { status: 403 }
    );
  }

  const updated = await prisma.student.update({
    where: { id },
    data: {
      ...(data.stage ? { stage: data.stage } : {}),
      ...(data.priority ? { priority: data.priority } : {}),
      ...(data.notes !== undefined ? { notes: scrubPII(data.notes) } : {}),
      ...(data.assignedToId !== undefined ? { assignedToId: data.assignedToId } : {}),
      ...(data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null }
        : {}),
      ...(data.consentStatus
        ? {
            consentStatus: data.consentStatus,
            ...(data.consentStatus === "ERASURE_REQUESTED"
              ? { erasureRequestedAt: new Date() }
              : {}),
          }
        : {}),
    },
    select: STUDENT_SAFE_SELECT,
  });

  const action =
    data.stage && data.stage !== existing.stage
      ? "STUDENT_STAGE_CHANGE"
      : data.assignedToId !== undefined
        ? "LEAD_ALLOCATE"
        : data.consentStatus === "ERASURE_REQUESTED"
          ? "ERASURE_REQUEST"
          : "STUDENT_UPDATE";

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action,
    entityType: "Student",
    entityId: updated.id,
    metadata: {
      studentCode: updated.studentCode,
      fromStage: existing.stage,
      toStage: updated.stage,
      reassignedTo: data.assignedToId ?? null,
      consentStatus: updated.consentStatus,
    },
  });

  return NextResponse.json({ student: updated });
}
