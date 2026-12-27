import Link from "next/link";
import { Lock, ArrowUpRight, Radio } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePageAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";
import { interactionScopeWhere } from "@/lib/scope";
import { WatermarkOverlay } from "@/components/WatermarkOverlay";
import { ChannelBadge, ChannelIcon } from "@/components/ChannelIcon";
import { CHANNELS, ROLE_LABELS, formatIST } from "@/lib/utils";

export default async function GatewayHubPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>;
}) {
  const ctx = await requirePageAuth();
  const sp = await searchParams;
  const activeChannel = sp.channel && CHANNELS.some((c) => c.key === sp.channel) ? sp.channel : "ALL";
  const scopeWhere = interactionScopeWhere(ctx);

  const [counts, interactions] = await Promise.all([
    prisma.interaction.groupBy({
      by: ["channel"],
      where: scopeWhere,
      _count: { _all: true },
    }),
    prisma.interaction.findMany({
      where: {
        ...scopeWhere,
        ...(activeChannel !== "ALL" ? { channel: activeChannel as never } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        channel: true,
        direction: true,
        summary: true,
        body: true,
        status: true,
        maskedTarget: true,
        providerRef: true,
        createdAt: true,
        student: {
          select: { id: true, fullName: true, studentCode: true, programInterest: true },
        },
        actor: { select: { name: true } },
      },
    }),
  ]);

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "GATEWAY_HUB_VIEW",
    entityType: "Interaction",
    metadata: { channel: activeChannel, returned: interactions.length },
  });

  const countMap = new Map(counts.map((c) => [c.channel, c._count._all]));

  return (
    <div className="space-y-6 no-copy">
      <WatermarkOverlay
        userName={ctx.user.name}
        role={ROLE_LABELS[ctx.user.role] ?? ctx.user.role}
        deviceLabel={ctx.device?.label}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Radio className="h-5 w-5 text-emerald-600" />
            Omnichannel Gateway Hub
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            One masked gateway for Calls, WhatsApp, SMS, Email, Web Chat, Video & Walk-ins.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
          <Lock className="h-3.5 w-3.5" />
          In-Memory Decryption Only · 0 Raw PII Egress
        </div>
      </div>

      {/* 7-Channel Adapter Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {CHANNELS.map((ch) => {
          const total = countMap.get(ch.key) ?? 0;
          const active = activeChannel === ch.key;
          return (
            <Link
              key={ch.key}
              href={active ? "/gateway" : `/gateway?channel=${ch.key}`}
              className={`rounded-xl border p-3 transition-all ${
                active
                  ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                  : "bg-white text-slate-800 border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <ChannelIcon channel={ch.key} className="h-4 w-4" />
                <span
                  className={`text-[10px] font-semibold ${
                    active
                      ? "text-amber-300"
                      : process.env.OMNICHANNEL_MODE === "live"
                        ? "text-emerald-600"
                        : "text-amber-600"
                  }`}
                >
                  {process.env.OMNICHANNEL_MODE === "live" ? "LIVE" : "MOCK"}
                </span>
              </div>
              <div className="text-xs font-bold mt-2">{ch.label}</div>
              <div className={`text-[11px] font-mono ${active ? "text-slate-300" : "text-slate-500"}`}>
                {total} events
              </div>
            </Link>
          );
        })}
      </div>

      {/* Unified Feed (max 25) */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {activeChannel === "ALL" ? "All Channels Feed" : `${activeChannel.replace("_", " ")} Feed`} (latest 25)
            </h2>
            <p className="text-[11px] text-slate-500">Click any event to reply through the student&apos;s masked composer</p>
          </div>
          {activeChannel !== "ALL" && (
            <Link href="/gateway" className="text-xs font-semibold text-indigo-600 hover:underline">
              Clear filter
            </Link>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {interactions.map((i) => (
            <Link
              key={i.id}
              href={`/students/${i.student.id}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <ChannelBadge channel={i.channel} />
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {i.direction}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{i.student.fullName}</span>
                  <span className="font-mono text-[10px] text-slate-400">{i.student.studentCode}</span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-1">{i.body}</p>
                <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
                  {i.maskedTarget && <span>target: {i.maskedTarget}</span>}
                  {i.providerRef && <span>ref: {i.providerRef}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500">
                <span>{formatIST(i.createdAt)}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
