import { requirePageAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { StudentsTableClient } from "@/components/StudentsTableClient";
import { ROLE_LABELS } from "@/lib/utils";

export default async function StudentsPage() {
  const ctx = await requirePageAuth();

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "STUDENTS_PAGE_VIEW",
    entityType: "Student",
  });

  return (
    <div className="space-y-5 no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
      />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Students Directory</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {ctx.user.role === "COUNSELLOR"
            ? "Scoped to your assigned students only. Click a student to open their watermarked 7-channel timeline."
            : "All university leads across teams. Paginated at 25 max with rate-velocity monitoring."}
        </p>
      </div>

      <StudentsTableClient />
    </div>
  );
}
