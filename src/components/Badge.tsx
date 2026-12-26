import { cn, getStageMeta, ROLE_LABELS } from "@/lib/utils";

export function StageBadge({ stage }: { stage: string }) {
  const meta = getStageMeta(stage);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[12px] font-medium leading-none",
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
    URGENT: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30",
    HIGH: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
    MEDIUM: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]",
    LOW: "bg-[var(--bg-surface)] text-[var(--ink-muted)] border-[var(--border-hairline)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide leading-none",
        styles[priority] ?? styles.MEDIUM
      )}
    >
      {priority}
    </span>
  );
}

export function ConsentBadge({ status }: { status: string }) {
  const styles: Record<string, { label: string; cls: string }> = {
    GRANTED: { label: "DPDP Granted", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
    PENDING: { label: "Consent Pending", cls: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30" },
    OPTED_OUT: { label: "Opted Out", cls: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30" },
    ERASURE_REQUESTED: { label: "Erasure Req.", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35" },
    ERASED: { label: "Erased", cls: "bg-[var(--bg-muted)] text-[var(--ink-muted)] border-[var(--border-strong)]" },
  };
  const info = styles[status] ?? styles.PENDING;
  return (
    <span className={cn("inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-medium leading-none", info.cls)}>
      {info.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    ADMIN: "bg-[#0F766E] text-white border-[#0F766E]",
    MANAGER: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
    TEAM_LEAD: "bg-[var(--bg-muted)] text-[var(--ink-primary)] border-[var(--border-strong)]",
    COUNSELLOR: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium leading-none",
        styles[role] ?? styles.COUNSELLOR
      )}
    >
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}
