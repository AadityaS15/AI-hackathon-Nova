import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const MAX_PAGE_SIZE = 25;

export function clampPageSize(value: string | number | null | undefined): number {
  const n = typeof value === "number" ? value : Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n) || n < 1) return MAX_PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, n);
}

export function clampPage(value: string | number | null | undefined): number {
  const n = typeof value === "number" ? value : Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return n;
}

export function formatIST(date: string | Date | null | undefined, includeTime = true): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(includeTime
      ? {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }
      : {}),
  }).format(d);
}

export function formatRelativeIST(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const diffMs = Date.now() - d.getTime();
  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  const future = diffMs < 0;
  if (absSec < 60) return future ? "in <1m" : "just now";
  const min = Math.floor(absSec / 60);
  if (min < 60) return future ? `in ${min}m` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return future ? `in ${hr}h` : `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return future ? `in ${days}d` : `${days}d ago`;
}

export const PIPELINE_STAGES = [
  { key: "NEW", label: "New Lead", color: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]", dot: "bg-slate-500" },
  { key: "CONTACTED", label: "Contacted", color: "bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--border-strong)]", dot: "bg-slate-700" },
  { key: "COUNSELLING", label: "Counselling", color: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]", dot: "bg-[#0F766E]" },
  { key: "APPLIED", label: "Applied", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30", dot: "bg-amber-500" },
  { key: "OFFERED", label: "Offered", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30", dot: "bg-emerald-500" },
  { key: "ENROLLED", label: "Enrolled", color: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border-emerald-600/35", dot: "bg-emerald-600" },
  { key: "LOST", label: "Lost", color: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30", dot: "bg-rose-500" },
] as const;

export const CHANNELS = [
  { key: "CALL", label: "Voice Call", color: "bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--border-hairline)]" },
  { key: "WHATSAPP", label: "WhatsApp", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  { key: "SMS", label: "SMS", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  { key: "EMAIL", label: "Email", color: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]" },
  { key: "WEB_CHAT", label: "Web Chat", color: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]" },
  { key: "VIDEO", label: "Video Call", color: "bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--border-strong)]" },
  { key: "WALK_IN", label: "Walk-in", color: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]" },
] as const;

export function getStageMeta(stage: string) {
  return PIPELINE_STAGES.find((s) => s.key === stage) ?? PIPELINE_STAGES[0];
}

export function getChannelMeta(channel: string) {
  return CHANNELS.find((c) => c.key === channel) ?? CHANNELS[0];
}

export const ROLE_LABELS: Record<string, string> = {
  COUNSELLOR: "Counsellor",
  TEAM_LEAD: "Team Lead",
  MANAGER: "Manager",
  ADMIN: "Administrator",
};

export function hasRoleLevel(role: string, minimum: "COUNSELLOR" | "TEAM_LEAD" | "MANAGER" | "ADMIN"): boolean {
  const rank: Record<string, number> = {
    COUNSELLOR: 1,
    TEAM_LEAD: 2,
    MANAGER: 3,
    ADMIN: 4,
  };
  return (rank[role] ?? 0) >= rank[minimum];
}
