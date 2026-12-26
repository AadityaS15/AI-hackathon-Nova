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
  { key: "NEW", label: "New Lead", color: "bg-sky-50 text-sky-700 border-sky-200", dot: "bg-sky-500" },
  { key: "CONTACTED", label: "Contacted", color: "bg-indigo-50 text-indigo-700 border-indigo-200", dot: "bg-indigo-500" },
  { key: "COUNSELLING", label: "Counselling", color: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500" },
  { key: "APPLIED", label: "Applied", color: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  { key: "OFFERED", label: "Offered", color: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  { key: "ENROLLED", label: "Enrolled", color: "bg-teal-50 text-teal-800 border-teal-200", dot: "bg-teal-600" },
  { key: "LOST", label: "Lost", color: "bg-rose-50 text-rose-700 border-rose-200", dot: "bg-rose-500" },
] as const;

export const CHANNELS = [
  { key: "CALL", label: "Voice Call", color: "bg-blue-50 text-blue-700 border-blue-200" },
  { key: "WHATSAPP", label: "WhatsApp", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { key: "SMS", label: "SMS", color: "bg-amber-50 text-amber-700 border-amber-200" },
  { key: "EMAIL", label: "Email", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { key: "WEB_CHAT", label: "Web Chat", color: "bg-cyan-50 text-cyan-700 border-cyan-200" },
  { key: "VIDEO", label: "Video Call", color: "bg-purple-50 text-purple-700 border-purple-200" },
  { key: "WALK_IN", label: "Walk-in", color: "bg-rose-50 text-rose-700 border-rose-200" },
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
