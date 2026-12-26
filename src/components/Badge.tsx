import { cn, getStageMeta, ROLE_LABELS } from "@/lib/utils";

export function StageBadge({ stage }: { stage: string }) {
  const meta = getStageMeta(stage);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        meta.color
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    URGENT: "bg-rose-50 text-rose-700 border-rose-200",
    HIGH: "bg-amber-50 text-amber-700 border-amber-200",
    MEDIUM: "bg-slate-100 text-slate-700 border-slate-200",
    LOW: "bg-slate-50 text-slate-500 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        styles[priority] ?? styles.MEDIUM
      )}
    >
      {priority}
    </span>
  );
}

export function ConsentBadge({ status }: { status: string }) {
  const styles: Record<string, { label: string; cls: string }> = {
    GRANTED: { label: "DPDP Consent", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    PENDING: { label: "Consent Pending", cls: "bg-amber-50 text-amber-700 border-amber-200" },
    OPTED_OUT: { label: "Opted Out", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    ERASURE_REQUESTED: { label: "Erasure Req.", cls: "bg-orange-50 text-orange-700 border-orange-200" },
    ERASED: { label: "Erased", cls: "bg-slate-200 text-slate-600 border-slate-300" },
  };
  const info = styles[status] ?? styles.PENDING;
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", info.cls)}>
      {info.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    ADMIN: "bg-slate-900 text-white",
    MANAGER: "bg-indigo-100 text-indigo-800",
    TEAM_LEAD: "bg-violet-100 text-violet-800",
    COUNSELLOR: "bg-sky-100 text-sky-800",
  };
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold", styles[role] ?? "bg-slate-100 text-slate-700")}>
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}
