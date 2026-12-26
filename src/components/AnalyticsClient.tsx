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

const STAGE_COLORS = ["#0ea5e9", "#6366f1", "#8b5cf6", "#f59e0b", "#10b981", "#0d9488", "#f43f5e"];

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
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error}
      </div>
    );
  }
  if (!data) {
    return <div className="py-12 text-center text-sm text-slate-500">Computing funnel analytics…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Pipeline Leads" value={data.totalStudents} icon={<Users className="h-4 w-4 text-indigo-600" />} />
        <StatCard label="Enrolled Students" value={`${data.enrolled} (${data.conversionRate}%)`} icon={<TrendingUp className="h-4 w-4 text-emerald-600" />} />
        <StatCard label="Tamper-Evident Logs" value={data.security.auditCount} icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />} />
        <StatCard label="Blocks / Rate Flags" value={`${data.security.blockedCount} / ${data.security.rateFlagCount}`} icon={<AlertTriangle className="h-4 w-4 text-rose-600" />} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Funnel Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Admission Funnel by Stage</h2>
          <p className="text-[11px] text-slate-500 mb-4">Aggregate counts across all assigned counsellors</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.funnel} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="stage" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {data.funnel.map((entry, idx) => (
                    <Cell key={entry.stage} fill={STAGE_COLORS[idx % STAGE_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Channel Volume Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Omnichannel Gateway Volume</h2>
          <p className="text-[11px] text-slate-500 mb-4">All 7 channels unified into one student timeline</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.channels} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="channel" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f172a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sources + Consent */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Lead Source Attribution</h2>
          <div className="space-y-2.5">
            {data.sources.map((src) => {
              const pct = data.totalStudents > 0 ? Math.round((src.count / data.totalStudents) * 100) : 0;
              return (
                <div key={src.source} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{src.source}</span>
                    <span className="font-mono text-slate-500">{src.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">DPDP Act 2027 Consent Ledger</h2>
          <div className="grid grid-cols-2 gap-3">
            {data.consent.map((c) => (
              <div key={c.status} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">{c.status}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{c.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Counsellor Leaderboard */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Counsellor Workload & Conversion Leaderboard</h2>
          <p className="text-[11px] text-slate-500">Used by the smart allocation engine for fair lead balancing</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Counsellor</th>
                <th className="py-3 px-4">Specialization</th>
                <th className="py-3 px-4 text-right">Assigned / Cap</th>
                <th className="py-3 px-4 text-right">Interactions</th>
                <th className="py-3 px-4 text-right">Enrolled</th>
                <th className="py-3 px-4 text-right">Conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.counsellors.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-[10px] text-slate-400">{c.teamName}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{c.specialization}</td>
                  <td className="py-3 px-4 text-right font-mono">{c.assigned} / {c.dailyCapacity}</td>
                  <td className="py-3 px-4 text-right font-mono">{c.interactions}</td>
                  <td className="py-3 px-4 text-right font-semibold text-emerald-700">{c.enrolled}</td>
                  <td className="py-3 px-4 text-right font-mono">{c.conversionRate}%</td>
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold text-slate-900 mt-2">{value}</div>
    </div>
  );
}
