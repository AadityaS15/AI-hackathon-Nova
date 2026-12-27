import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma, PipelineStage, Priority } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  blindIndexEmail,
  blindIndexPhone,
  encryptPII,
  maskEmail,
  maskPhone,
  scrubPII,
} from "@/lib/crypto";
import { STUDENT_SAFE_SELECT } from "@/lib/student-projection";
import { appendAuditLog } from "@/lib/audit";
import { studentScopeWhere } from "@/lib/scope";
import { checkAndFlagViewRate } from "@/lib/rate-limit";
import { pickCounsellorForLead } from "@/lib/allocation";
import { MAX_PAGE_SIZE, clampPage, clampPageSize, hasRoleLevel } from "@/lib/utils";

const createStudentSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  email: z.string().email(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  board: z.string().min(2).max(40).optional(),
  percentage: z.number().min(0).max(100).optional(),
  programInterest: z.string().min(2).max(120),
  campus: z.string().min(2).max(80).optional(),
  leadSource: z.string().min(2).max(80).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  notes: z.string().max(1000).optional(),
  assignedToId: z.string().optional(),
});

export async function GET(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const url = new URL(request.url);
  const page = clampPage(url.searchParams.get("page"));
  // STRICT cap at 25 per page — bulk listing is impossible
  const requestedLimit = Number.parseInt(url.searchParams.get("pageSize") ?? "25", 10);
  const pageSize = clampPageSize(url.searchParams.get("pageSize"));
  const q = (url.searchParams.get("q") ?? "").trim();
  const stage = (url.searchParams.get("stage") ?? "").trim();
  const source = (url.searchParams.get("source") ?? "").trim();
  const priority = (url.searchParams.get("priority") ?? "").trim();
  const assignee = (url.searchParams.get("assignedToId") ?? "").trim();

  // Check & flag per-user list velocity
  const rate = await checkAndFlagViewRate({
    userId: ctx.user.id,
    userEmail: ctx.user.email,
    userRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_LIST",
    path: url.pathname,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `View rate limit exceeded (${rate.count}/${rate.limit} per ${rate.windowType?.toLowerCase()}). This activity has been flagged for security review.`,
        rateLimited: true,
      },
      { status: 429 }
    );
  }

  const where: Prisma.StudentWhereInput = { ...studentScopeWhere(ctx) };

  // Optional assignee filter only narrows within the caller's authorized scope
  if (assignee && ctx.user.role !== "COUNSELLOR") {
    where.assignedToId = assignee === "unassigned" ? null : assignee;
  }

  if (stage && ["NEW", "CONTACTED", "COUNSELLING", "APPLIED", "OFFERED", "ENROLLED", "LOST"].includes(stage)) {
    where.stage = stage as PipelineStage;
  }
  if (priority && ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(priority)) {
    where.priority = priority as Priority;
  }
  if (source) {
    where.leadSource = source;
  }

  if (q) {
    const orClauses: Prisma.StudentWhereInput[] = [
      { fullName: { contains: q, mode: "insensitive" } },
      { studentCode: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { programInterest: { contains: q, mode: "insensitive" } },
    ];
    // Blind-index exact search without decrypting stored PII
    if (q.includes("@")) {
      orClauses.push({ emailHash: blindIndexEmail(q) });
    }
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 10) {
      orClauses.push({ phoneHash: blindIndexPhone(digits) });
    }
    where.OR = orClauses;
  }

  const [total, items] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      select: STUDENT_SAFE_SELECT,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_LIST",
    entityType: "Student",
    metadata: {
      page,
      pageSize,
      requestedLimit: Number.isFinite(requestedLimit) ? requestedLimit : null,
      cappedAtMax: MAX_PAGE_SIZE,
      returned: items.length,
      stage: stage || null,
      hasSearch: Boolean(q),
    },
  });

  return NextResponse.json({
    items,
    pagination: {
      page,
      pageSize,
      maxPageSize: MAX_PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    rateStatus: {
      minuteCount: rate.minuteCount + 1,
      limit: rate.limit,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  let parsed;
  try {
    parsed = createStudentSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const phoneHash = blindIndexPhone(data.phone);
  const emailHash = blindIndexEmail(data.email);

  const duplicate = await prisma.student.findFirst({
    where: { OR: [{ phoneHash }, { emailHash }] },
    select: { id: true, studentCode: true, fullName: true },
  });

  if (duplicate) {
    return NextResponse.json(
      {
        error: `Duplicate student detected via blind-index match (${duplicate.studentCode}).`,
        duplicateId: duplicate.id,
      },
      { status: 409 }
    );
  }

  const assignedToId =
    hasRoleLevel(ctx.user.role, "TEAM_LEAD") && data.assignedToId
      ? data.assignedToId
      : ctx.user.role === "COUNSELLOR"
        ? ctx.user.id
        : await pickCounsellorForLead(data.programInterest);

  const count = await prisma.student.count();
  const studentCode = `EDU-2026-${String(count + 1).padStart(4, "0")}`;

  const created = await prisma.student.create({
    data: {
      studentCode,
      fullName: data.fullName.trim(),
      city: data.city.trim(),
      state: data.state.trim(),
      board: data.board?.trim() || "CBSE",
      percentage: data.percentage ?? null,
      programInterest: data.programInterest.trim(),
      campus: data.campus?.trim() || "Bengaluru",
      leadSource: data.leadSource?.trim() || "Walk-in",
      priority: data.priority ?? "MEDIUM",
      leadScore: 68,
      notes: data.notes ? scrubPII(data.notes) : "",
      phoneEncrypted: encryptPII(data.phone.trim()),
      emailEncrypted: encryptPII(data.email.trim().toLowerCase()),
      phoneMasked: maskPhone(data.phone),
      emailMasked: maskEmail(data.email),
      phoneHash,
      emailHash,
      consentStatus: "GRANTED",
      consentCapturedAt: new Date(),
      consentChannel: data.leadSource?.trim() || "Walk-in",
      retentionExpiresAt: new Date(Date.now() + 730 * 24 * 3_600_000),
      slaDueAt: new Date(Date.now() + 4 * 3_600_000),
      assignedToId,
    },
    select: STUDENT_SAFE_SELECT,
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_CREATE",
    entityType: "Student",
    entityId: created.id,
    metadata: {
      studentCode: created.studentCode,
      phoneMasked: created.phoneMasked,
      emailMasked: created.emailMasked,
      encryptedAtRest: "AES-256-GCM",
    },
  });

  return NextResponse.json({ student: created }, { status: 201 });
}
