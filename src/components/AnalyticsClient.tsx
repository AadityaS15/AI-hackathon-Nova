"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { TrendingUp, Users, ShieldCheck, AlertTriangle } from "lucide-react";

interface AnalyticsData {
  totalStudents: number;
  enrolled: number;
  conversionRate: number;
  security: { blockedCount: number; rateFlagCount: number; auditCount: number };
  funnel: Array<{ stage: string; count: number }>;
  sources: Array<{ source: string; count: number }>;
  channels: Array<{ channel: string; count: number }>;
  consent: Array<{ status: string; count: number }>;
  counsellors: Array<{
    id: string;
    name: string;
    teamName: string;
    specialization: string;
    dailyCapacity: number;
    assigned: number;
    interactions: number;
    enrolled: number;
    conversionRate: number;
  }>;
}

const STAGE_COLORS = ["#64748b", "#475569", "#0F766E", "#d97706", "#059669", "#047857", "#dc2626"];

export function AnalyticsClient() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/analytics", { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load analytics");
        setData(json);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 p-4 text-[13px] text-rose-700 dark:text-rose-300 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface h-24 animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="surface h-72 animate-pulse" />
          <div className="surface h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Clean KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Pipeline Leads"
          value={data.totalStudents}
          icon={<Users className="h-4 w-4 text-[#0F766E]" />}
        />
        <StatCard
          label="Enrolled (Conversion)"
          value={`${data.enrolled} (${data.conversionRate}%)`}
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
        />
        <StatCard
          label="Hash-Chained Audit Rows"
          value={data.security.auditCount}
          icon={<ShieldCheck className="h-4 w-4 text-[#0F766E]" />}
        />
        <StatCard
          label="Blocks / Rate Flags"
          value={`${data.security.blockedCount} / ${data.security.rateFlagCount}`}
          icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
        />
      </div>

      {/* Funnel + Channel Mix */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="surface p-4">
          <div className="mb-3">
            <h2 className="text-[14px] font-semibold">Admission Funnel</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">Aggregate counts by pipeline stage</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.funnel} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <Tooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {data.funnel.map((entry, idx) => (
                    <Cell key={entry.stage} fill={STAGE_COLORS[idx % STAGE_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface p-4">
          <div className="mb-3">
            <h2 className="text-[14px] font-semibold">Channel Mix (7 Unified Channels)</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">Touchpoints through the masked gateway</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.channels} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                <XAxis dataKey="channel" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sources + DPDP Consent */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="surface p-4">
          <h2 className="text-[14px] font-semibold mb-3">Lead Source Attribution</h2>
          <div className="space-y-2.5">
            {data.sources.map((src) => {
              const pct = data.totalStudents > 0 ? Math.round((src.count / data.totalStudents) * 100) : 0;
              return (
                <div key={src.source} className="space-y-1">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-medium">{src.source}</span>
                    <span className="font-mono text-[var(--ink-muted)]">
                      {src.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-[4px] bg-[var(--bg-muted)] overflow-hidden">
                    <div className="h-full bg-[#0F766E]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="surface p-4">
          <h2 className="text-[14px] font-semibold mb-3">DPDP Act 2027 Consent Ledger</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {data.consent.map((c) => (
              <div
                key={c.status}
                className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3"
              >
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">{c.status}</div>
                <div className="text-[20px] font-semibold font-mono mt-1">{c.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Dense Counsellor Table with Sticky Header */}
      <div className="surface overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)]">
          <h2 className="text-[14px] font-semibold">Counsellor Workload &amp; Conversion</h2>
          <p className="text-[12px] text-[var(--ink-muted)]">
            Capacity-weighted allocation targets across active staff
          </p>
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="sticky top-0 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
              <tr className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2.5 px-4">Counsellor</th>
                <th className="py-2.5 px-4">Specialization</th>
                <th className="py-2.5 px-4 text-right">Assigned / Cap</th>
                <th className="py-2.5 px-4 text-right">Interactions</th>
                <th className="py-2.5 px-4 text-right">Enrolled</th>
                <th className="py-2.5 px-4 text-right">Conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {data.counsellors.map((c) => (
                <tr key={c.id} className="hover:bg-[var(--bg-subtle)]">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">{c.teamName}</div>
                  </td>
                  <td className="py-2.5 px-4 text-[var(--ink-secondary)]">{c.specialization}</td>
                  <td className="py-2.5 px-4 text-right font-mono">
                    {c.assigned} / {c.dailyCapacity}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{c.interactions}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {c.enrolled}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{c.conversionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="surface p-4">
      <div className="flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-[24px] font-semibold tracking-tight font-mono mt-1.5">{value}</div>
    </div>
  );
}
