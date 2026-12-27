import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { studentScopeWhere } from "@/lib/scope";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { PipelineBoardClient } from "@/components/PipelineBoardClient";
import { ROLE_LABELS } from "@/lib/utils";

export default async function PipelinePage() {
  const ctx = await requirePageAuth();
  const where = studentScopeWhere(ctx);

  // Hard-capped at 25 records per policy; every view is logged to the audit chain
  const students = await prisma.student.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 25,
    select: {
      id: true,
      studentCode: true,
      fullName: true,
      city: true,
      programInterest: true,
      phoneMasked: true,
      stage: true,
      priority: true,
      leadScore: true,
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
    action: "PIPELINE_VIEW",
    entityType: "Student",
    metadata: { returned: students.length, cap: 25 },
  });

  return (
    <div className="space-y-5 no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
      />
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Counselling Pipeline</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Advance students across stages with one click — every move is logged to the SHA-256 audit chain.
        </p>
      </div>
      <PipelineBoardClient initialItems={students} />
    </div>
  );
}
