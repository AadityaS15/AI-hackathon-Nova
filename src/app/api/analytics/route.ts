import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import {
  counsellorScopeWhere,
  interactionScopeWhere,
  studentScopeWhere,
} from "@/lib/scope";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "TEAM_LEAD" });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;
  const sScope = studentScopeWhere(ctx);
  const iScope = interactionScopeWhere(ctx);
  const cScope = counsellorScopeWhere(ctx);

  const [
    totalStudents,
    stageGroups,
    sourceGroups,
    channelGroups,
    consentGroups,
    counsellors,
    blockedCount,
    rateFlagCount,
    auditCount,
  ] = await Promise.all([
    prisma.student.count({ where: sScope }),
    prisma.student.groupBy({ by: ["stage"], where: sScope, _count: { _all: true } }),
    prisma.student.groupBy({ by: ["leadSource"], where: sScope, _count: { _all: true } }),
    prisma.interaction.groupBy({ by: ["channel"], where: iScope, _count: { _all: true } }),
    prisma.student.groupBy({ by: ["consentStatus"], where: sScope, _count: { _all: true } }),
    prisma.user.findMany({
      where: { role: "COUNSELLOR", active: true, ...cScope },
      select: {
        id: true,
        name: true,
        teamName: true,
        specialization: true,
        dailyCapacity: true,
        _count: {
          select: {
            assignedStudents: true,
            interactions: true,
          },
        },
        assignedStudents: {
          where: { stage: "ENROLLED" },
          select: { id: true },
        },
      },
    }),
    prisma.blockedAttemptLog.count(),
    prisma.rateLimitEvent.count({ where: { resolved: false } }),
    prisma.auditLog.count(),
  ]);

  const stageOrder = ["NEW", "CONTACTED", "COUNSELLING", "APPLIED", "OFFERED", "ENROLLED", "LOST"];
  const funnel = stageOrder.map((st) => ({
    stage: st,
    count: stageGroups.find((g) => g.stage === st)?._count._all ?? 0,
  }));

  const sources = sourceGroups
    .map((g) => ({ source: g.leadSource, count: g._count._all }))
    .sort((a, b) => b.count - a.count);

  const channels = channelGroups
    .map((g) => ({ channel: g.channel, count: g._count._all }))
    .sort((a, b) => b.count - a.count);

  const consent = consentGroups.map((g) => ({ status: g.consentStatus, count: g._count._all }));

  const counsellorStats = counsellors.map((c) => ({
    id: c.id,
    name: c.name,
    teamName: c.teamName,
    specialization: c.specialization,
    dailyCapacity: c.dailyCapacity,
    assigned: c._count.assignedStudents,
    interactions: c._count.interactions,
    enrolled: c.assignedStudents.length,
    conversionRate:
      c._count.assignedStudents > 0
        ? Math.round((c.assignedStudents.length / c._count.assignedStudents) * 100)
        : 0,
  }));

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "ANALYTICS_VIEW",
    entityType: "Analytics",
    metadata: { totalStudents, teamScoped: ctx.user.role === "TEAM_LEAD" },
  });

  return NextResponse.json({
    totalStudents,
    enrolled: funnel.find((f) => f.stage === "ENROLLED")?.count ?? 0,
    conversionRate:
      totalStudents > 0
        ? Math.round(((funnel.find((f) => f.stage === "ENROLLED")?.count ?? 0) / totalStudents) * 1000) /
          10
        : 0,
    security: {
      blockedCount,
      rateFlagCount,
      auditCount,
    },
    funnel,
    sources,
    channels,
    consent,
    counsellors: counsellorStats,
  });
}
