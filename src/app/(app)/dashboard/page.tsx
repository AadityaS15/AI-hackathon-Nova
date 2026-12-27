import Link from "next/link";
import {
  Users,
  Clock,
  ShieldCheck,
  Radio,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { studentScopeWhere, interactionScopeWhere, followUpScopeWhere } from "@/lib/scope";
import { STUDENT_SAFE_SELECT } from "@/lib/student-projection";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { StageBadge, PriorityBadge } from "@/components/Badge";
import { ChannelBadge } from "@/components/ChannelIcon";
import { formatRelativeIST, hasRoleLevel, ROLE_LABELS } from "@/lib/utils";

export default async function DashboardPage() {
  const ctx = await requirePageAuth();
  const isCounsellor = ctx.user.role === "COUNSELLOR";
  const scopeWhere = studentScopeWhere(ctx);

  const [
    totalLeads,
    newLeads,
    enrolledLeads,
    overdueTasks,
    recentStudents,
    recentInteractions,
    blockedAttempts,
    rateFlags,
  ] = await Promise.all([
    prisma.student.count({ where: scopeWhere }),
    prisma.student.count({ where: { ...scopeWhere, stage: "NEW" } }),
    prisma.student.count({ where: { ...scopeWhere, stage: "ENROLLED" } }),
    prisma.followUpTask.findMany({
      where: {
        ...followUpScopeWhere(ctx),
        completed: false,
      },
      orderBy: { dueAt: "asc" },
      take: 6,
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, phoneMasked: true } },
      },
    }),
    prisma.student.findMany({
      where: scopeWhere,
      select: STUDENT_SAFE_SELECT,
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
    prisma.interaction.findMany({
      where: interactionScopeWhere(ctx),
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        channel: true,
        direction: true,
        summary: true,
        maskedTarget: true,
        createdAt: true,
        student: { select: { id: true, fullName: true, studentCode: true } },
      },
    }),
    hasRoleLevel(ctx.user.role, "TEAM_LEAD") ? prisma.blockedAttemptLog.count() : Promise.resolve(0),
    hasRoleLevel(ctx.user.role, "TEAM_LEAD")
      ? prisma.rateLimitEvent.count({ where: { resolved: false } })
      : Promise.resolve(0),
  ]);

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "DASHBOARD_VIEW",
    entityType: "Student",
    metadata: {
      totalLeads,
      recentStudents: recentStudents.length,
      recentInteractions: recentInteractions.length,
    },
  });

  const conv = totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 1000) / 10 : 0;

  return (
    <div className="space-y-5 no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">
            {ctx.user.name.split(" ")[0]}&apos;s Desk
          </h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
            {ROLE_LABELS[ctx.user.role]} · {ctx.user.teamName} · Masked &amp; watermarked
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[13px] font-medium px-3.5 py-1.5 transition-colors"
          >
            <Users className="h-3.5 w-3.5" />
            Students
          </Link>
          <Link
            href="/gateway"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium px-3.5 py-1.5 transition-colors"
          >
            <Radio className="h-3.5 w-3.5 text-[#0F766E]" />
            Omnichannel Hub
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label={isCounsellor ? "My Active Leads" : "Total Leads"}
          value={String(totalLeads)}
          sub={`${newLeads} awaiting first contact`}
          icon={<Users className="h-4 w-4 text-[#0F766E]" />}
        />
        <KpiCard
          label="Enrolled (Conversion)"
          value={`${enrolledLeads} (${conv}%)`}
          sub="Across 7 intake channels"
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
        />
        <KpiCard
          label="Pending Follow-ups"
          value={String(overdueTasks.length)}
          sub="Calls, WhatsApp & video"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
        />
        {hasRoleLevel(ctx.user.role, "TEAM_LEAD") ? (
          <KpiCard
            label="Security Blocks / Flags"
            value={`${blockedAttempts} / ${rateFlags}`}
            sub="Logged to SHA-256 chain"
            icon={<AlertTriangle className="h-4 w-4 text-rose-600" />}
          />
        ) : (
          <KpiCard
            label="Zero-Egress Posture"
            value="Protected"
            sub="Raw PII never sent to browser"
            icon={<ShieldCheck className="h-4 w-4 text-[#0F766E]" />}
          />
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Recent Students */}
        <div className="lg:col-span-2 surface overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div>
              <h2 className="text-[14px] font-semibold">
                {isCounsellor ? "My Recently Updated Students" : "Recently Updated Pipeline"}
              </h2>
              <p className="text-[12px] text-[var(--ink-muted)]">AES-256-GCM at rest · Masked preview only</p>
            </div>
            <Link
              href="/students"
              className="text-[12px] font-medium text-[#0F766E] hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {recentStudents.map((s) => (
              <Link
                key={s.id}
                href={`/students/${s.id}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold truncate">{s.fullName}</span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">{s.studentCode}</span>
                  </div>
                  <div className="text-[12px] text-[var(--ink-secondary)] truncate mt-0.5">
                    {s.programInterest} · {s.city} · <span className="font-mono">{s.phoneMasked}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PriorityBadge priority={s.priority} />
                  <StageBadge stage={s.stage} />
                </div>
              </Link>
            ))}
            {recentStudents.length === 0 && (
              <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
                No students assigned yet.
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Follow-ups */}
        <div className="surface overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-hairline)]">
            <h2 className="text-[14px] font-semibold">Follow-up Queue</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">Next scheduled touchpoints</p>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {overdueTasks.map((task) => (
              <Link
                key={task.id}
                href={`/students/${task.student.id}`}
                className="block px-4 py-3 hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <ChannelBadge channel={task.channel} />
                  <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                    {formatRelativeIST(task.dueAt)}
                  </span>
                </div>
                <div className="text-[12px] font-semibold mt-1.5">{task.title}</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  {task.student.fullName} · <span className="font-mono">{task.student.phoneMasked}</span>
                </div>
              </Link>
            ))}
            {overdueTasks.length === 0 && (
              <div className="p-8 text-center text-[12px] text-[var(--ink-muted)] flex flex-col items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>All caught up</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Omnichannel Pulse */}
      <div className="surface overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <div>
            <h2 className="text-[14px] font-semibold">Unified Omnichannel Timeline Pulse</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Calls, WhatsApp, SMS, Email, Web Chat, Video &amp; Walk-ins through one gateway
            </p>
          </div>
          <Link href="/gateway" className="text-[12px] font-medium text-[#0F766E] hover:underline">
            Open Hub →
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[var(--border-hairline)]">
          {recentInteractions.map((i) => (
            <Link
              key={i.id}
              href={`/students/${i.student.id}`}
              className="bg-[var(--bg-surface)] p-4 hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <ChannelBadge channel={i.channel} />
                <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                  {formatRelativeIST(i.createdAt)}
                </span>
              </div>
              <div className="text-[13px] font-semibold mt-2 truncate">{i.student.fullName}</div>
              <div className="text-[12px] text-[var(--ink-secondary)] mt-0.5 line-clamp-2">{i.summary}</div>
              {i.maskedTarget && (
                <div className="text-[11px] font-mono text-[var(--ink-muted)] mt-1.5">
                  {i.maskedTarget} ({i.direction})
                </div>
              )}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-[var(--ink-muted)]">{label}</span>
        {icon}
      </div>
      <div className="text-[22px] font-semibold tracking-tight font-mono mt-1.5">{value}</div>
      <div className="text-[11px] text-[var(--ink-muted)] mt-1">{sub}</div>
    </div>
  );
}
