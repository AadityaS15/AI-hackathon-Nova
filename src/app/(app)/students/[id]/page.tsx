import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { canAccessStudent, counsellorScopeWhere } from "@/lib/scope";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { StudentDetailClient } from "@/components/StudentDetailClient";
import { ROLE_LABELS, hasRoleLevel } from "@/lib/utils";

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requirePageAuth();
  const { id } = await params;

  const studentMeta = await prisma.student.findUnique({
    where: { id },
    select: {
      studentCode: true,
      assignedToId: true,
      assignedTo: { select: { teamName: true } },
    },
  });

  const allowed = studentMeta ? canAccessStudent(ctx, studentMeta) : false;

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENT_PAGE_VIEW",
    entityType: "Student",
    entityId: id,
    metadata: { allowed, studentCode: allowed ? studentMeta?.studentCode ?? null : null },
  });

  const staffList = hasRoleLevel(ctx.user.role, "TEAM_LEAD")
    ? await prisma.user.findMany({
        where: { role: "COUNSELLOR", active: true, ...counsellorScopeWhere(ctx) },
        orderBy: { name: "asc" },
        select: { id: true, name: true, teamName: true },
      })
    : [];

  return (
    <div className="no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
        studentCode={allowed ? studentMeta?.studentCode : undefined}
      />
      <StudentDetailClient
        studentId={id}
        userRole={ctx.user.role}
        staffList={staffList}
      />
    </div>
  );
}
