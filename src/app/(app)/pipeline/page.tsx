import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { PipelineBoardClient } from "@/components/PipelineBoardClient";
import { ROLE_LABELS } from "@/lib/utils";

export default async function PipelinePage() {
  const ctx = await requirePageAuth();
  const where = ctx.user.role === "COUNSELLOR" ? { assignedToId: ctx.user.id } : {};

  // Show recent 120 active records across board columns with safe masked projection
  const students = await prisma.student.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 120,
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
