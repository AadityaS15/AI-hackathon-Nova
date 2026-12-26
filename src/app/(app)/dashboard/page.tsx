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
import { STUDENT_SAFE_SELECT } from "@/lib/student-projection";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { StageBadge, PriorityBadge } from "@/components/Badge";
import { ChannelBadge } from "@/components/ChannelIcon";
import { formatRelativeIST, hasRoleLevel, ROLE_LABELS } from "@/lib/utils";

export default async function DashboardPage() {
  const ctx = await requirePageAuth();
  const isCounsellor = ctx.user.role === "COUNSELLOR";
  const scopeWhere = isCounsellor ? { assignedToId: ctx.user.id } : {};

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
        ...(isCounsellor ? { assignedToId: ctx.user.id } : {}),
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
      where: isCounsellor ? { student: { assignedToId: ctx.user.id } } : {},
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

  const conv = totalLeads > 0 ? Math.round((enrolledLeads / totalLeads) * 1000) / 10 : 0;

  return (
    <div className="space-y-6 no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {ctx.user.name.split(" ")[0]}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {ROLE_LABELS[ctx.user.role]} Desk · {ctx.user.teamName} · All contacts masked & watermarked
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 transition-colors"
          >
            <Users className="h-3.5 w-3.5" />
            Open Student List
          </Link>
          <Link
            href="/gateway"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-3.5 py-2 transition-colors"
          >
            <Radio className="h-3.5 w-3.5 text-emerald-600" />
            Omnichannel Hub
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label={isCounsellor ? "My Active Leads" : "Total Leads"}
          value={String(totalLeads)}
          sub={`${newLeads} awaiting first contact`}
          icon={<Users className="h-4 w-4 text-indigo-600" />}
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
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
          />
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent Students */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isCounsellor ? "My Recently Updated Students" : "Recently Updated Pipeline"}
              </h2>
              <p className="text-[11px] text-slate-500">AES-256-GCM at rest · Masked preview only</p>
            </div>
            <Link
              href="/students"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentStudents.map((s) => (
              <Link
                key={s.id}
                href={`/students/${s.id}`}
                className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{s.fullName}</span>
                    <span className="font-mono text-[10px] text-slate-400">{s.studentCode}</span>
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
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
              <div className="p-8 text-center text-sm text-slate-500">No students assigned yet.</div>
            )}
          </div>
        </div>

        {/* Upcoming Follow-ups */}
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Follow-up Queue</h2>
            <p className="text-[11px] text-slate-500">Next scheduled touchpoints</p>
          </div>
          <div className="divide-y divide-slate-100">
            {overdueTasks.map((task) => (
              <Link
                key={task.id}
                href={`/students/${task.student.id}`}
                className="block px-5 py-3 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <ChannelBadge channel={task.channel} />
                  <span className="text-[11px] font-medium text-slate-500">
                    {formatRelativeIST(task.dueAt)}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900 mt-1.5">{task.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {task.student.fullName} · <span className="font-mono">{task.student.phoneMasked}</span>
                </div>
              </Link>
            ))}
            {overdueTasks.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <span>All caught up!</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Omnichannel Pulse */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Unified Omnichannel Timeline Pulse</h2>
            <p className="text-[11px] text-slate-500">
              Latest Calls, WhatsApp, SMS, Email, Web Chat, Video & Walk-ins through one gateway
            </p>
          </div>
          <Link href="/gateway" className="text-xs font-semibold text-indigo-600 hover:underline">
            Open Hub →
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-slate-100">
          {recentInteractions.map((i) => (
            <Link
              key={i.id}
              href={`/students/${i.student.id}`}
              className="bg-white p-4 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <ChannelBadge channel={i.channel} />
                <span className="text-[10px] text-slate-400">{formatRelativeIST(i.createdAt)}</span>
              </div>
              <div className="text-xs font-semibold text-slate-900 mt-2 truncate">
                {i.student.fullName}
              </div>
              <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">{i.summary}</div>
              {i.maskedTarget && (
                <div className="text-[10px] font-mono text-slate-400 mt-1.5">
                  via {i.maskedTarget} ({i.direction})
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <div className="h-8 w-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center">
          {icon}
        </div>
      </div>
      <div className="text-2xl font-bold tracking-tight text-slate-900 mt-2">{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
    </div>
  );
}
