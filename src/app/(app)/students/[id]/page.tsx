import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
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
    select: { studentCode: true },
  });

  const staffList = hasRoleLevel(ctx.user.role, "TEAM_LEAD")
    ? await prisma.user.findMany({
        where: { role: "COUNSELLOR", active: true },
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
        studentCode={studentMeta?.studentCode}
      />
      <StudentDetailClient
        studentId={id}
        userRole={ctx.user.role}
        staffList={staffList}
      />
    </div>
  );
}
