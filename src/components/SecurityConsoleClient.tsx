"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Plus,
  Trash2,
  Wifi,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Link2,
} from "lucide-react";
import { formatIST } from "@/lib/utils";

interface IpRule {
  id: string;
  cidr: string;
  label: string;
  description: string;
  active: boolean;
  createdAt: string;
}

interface BlockedItem {
  id: string;
  reason: string;
  ipAddress: string;
  path: string;
  method: string;
  userEmail: string | null;
  detail: string;
  createdAt: string;
}

interface AuditRow {
  id: string;
  seq: number;
  createdAt: string;
  actorEmail: string;
  actorRole: string;
  deviceLabel: string | null;
  ipAddress: string;
  action: string;
  entityType: string;
  entityId: string | null;
  prevHash: string;
  rowHash: string;
}

interface RateFlag {
  id: string;
  action: string;
  windowType: string;
  count: number;
  limitValue: number;
  ipAddress: string;
  resolved: boolean;
  createdAt: string;
  user: { name: string; email: string; role: string };
}

interface ChainResult {
  valid: boolean;
  totalChecked: number;
  headHash: string;
  brokenAtSeq: number | null;
  brokenReason: string | null;
  checkedAt: string;
}

export function SecurityConsoleClient() {
  const [ips, setIps] = useState<IpRule[]>([]);
  const [currentIp, setCurrentIp] = useState<string>("");
  const [blocked, setBlocked] = useState<BlockedItem[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);
  const [rateFlags, setRateFlags] = useState<RateFlag[]>([]);
  const [chain, setChain] = useState<ChainResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [newCidr, setNewCidr] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [ipRes, blkRes, audRes, rfRes] = await Promise.all([
      fetch("/api/admin/ips", { cache: "no-store" }),
      fetch("/api/admin/blocked?pageSize=25", { cache: "no-store" }),
      fetch("/api/admin/audit?pageSize=25", { cache: "no-store" }),
      fetch("/api/admin/rate-flags", { cache: "no-store" }),
    ]);

    if (ipRes.ok) {
      const d = await ipRes.json();
      setIps(d.rules ?? []);
      setCurrentIp(d.currentIp ?? "");
    }
    if (blkRes.ok) {
      const d = await blkRes.json();
      setBlocked(d.items ?? []);
    }
    if (audRes.ok) {
      const d = await audRes.json();
      setAudits(d.items ?? []);
    }
    if (rfRes.ok) {
      const d = await rfRes.json();
      setRateFlags(d.events ?? []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const verifyChain = async () => {
    setVerifying(true);
    try {
      const res = await fetch("/api/admin/audit/verify", { cache: "no-store" });
      if (res.ok) {
        setChain(await res.json());
        await loadAll();
      }
    } finally {
      setVerifying(false);
    }
  };

  const addIp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/ips", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cidr: newCidr, label: newLabel }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewCidr("");
      setNewLabel("");
      setMsg("Added IP/CIDR rule to active office allowlist.");
      await loadAll();
    } else {
      setMsg(data.error || "Failed to add IP rule.");
    }
  };

  const toggleIp = async (rule: IpRule) => {
    await fetch("/api/admin/ips", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: rule.id, active: !rule.active }),
    });
    await loadAll();
  };

  const deleteIp = async (id: string) => {
    await fetch(`/api/admin/ips?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadAll();
  };

  const resolveFlag = async (id: string) => {
    await fetch("/api/admin/rate-flags", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Hash Chain Verifier Hero */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 text-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <Link2 className="h-3.5 w-3.5" />
            Tamper-Evident SHA-256 Audit Chain
          </div>
          <h2 className="text-lg font-bold">
            {chain
              ? chain.valid
                ? `Integrity Verified — ${chain.totalChecked} rows intact`
                : `TAMPER DETECTED at seq #${chain.brokenAtSeq}`
              : "Verify Append-Only Audit Log Integrity"}
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            {chain
              ? chain.valid
                ? `Head SHA-256: ${chain.headHash.slice(0, 32)}…`
                : chain.brokenReason
              : "Every row commits to the SHA-256 hash of the previous row inside a serialized Postgres transaction."}
          </p>
        </div>
        <button
          onClick={verifyChain}
          disabled={verifying}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-4 py-2.5 transition-colors shrink-0 cursor-pointer disabled:opacity-60"
        >
          {verifying ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          {verifying ? "Verifying SHA-256 chain…" : "Verify Hash Chain Now"}
        </button>
      </div>

      {/* Office IP Allowlist */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Wifi className="h-4 w-4 text-emerald-600" />
              Office Network IP Allowlist (Admin-Editable)
            </h2>
            <p className="text-[11px] text-slate-500">
              Middleware blocks all requests unless source IP matches an active entry below. Your IP:{" "}
              <span className="font-mono font-semibold text-slate-800">{currentIp}</span>
            </p>
          </div>
          {currentIp && (
            <button
              onClick={() => {
                setNewCidr(currentIp);
                setNewLabel("Current Office Workstation");
              }}
              className="rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold px-2.5 py-1 cursor-pointer"
            >
              Fill My Current IP
            </button>
          )}
        </div>

        <form onSubmit={addIp} className="p-4 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row gap-2.5">
          <input
            required
            value={newCidr}
            onChange={(e) => setNewCidr(e.target.value)}
            placeholder="IP or CIDR (e.g. 203.0.113.10 or 10.20.0.0/16)"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
          />
          <input
            required
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Office Branch / ISP Label"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Rule
          </button>
        </form>
        {msg && <div className="px-5 py-2 text-xs text-indigo-700 bg-indigo-50 border-b border-indigo-100">{msg}</div>}

        <div className="divide-y divide-slate-100">
          {ips.map((rule) => (
            <div key={rule.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">{rule.cidr}</span>
                  <span className="font-semibold text-slate-700">{rule.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      rule.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {rule.active ? "ACTIVE" : "DISABLED"}
                  </span>
                </div>
                {rule.description && <div className="text-[11px] text-slate-500 mt-0.5">{rule.description}</div>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleIp(rule)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {rule.active ? "Disable" : "Enable"}
                </button>
                <button
                  onClick={() => deleteIp(rule.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Rate-Limit Anomaly Flags */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Rate-Limit Anomaly Flags ({rateFlags.filter((r) => !r.resolved).length} open)
          </h2>
          <p className="text-[11px] text-slate-500">Users exceeding per-minute or per-hour student view caps</p>
        </div>
        <div className="divide-y divide-slate-100">
          {rateFlags.map((rf) => (
            <div key={rf.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-slate-900">{rf.user.name}</span>{" "}
                <span className="text-slate-500">({rf.user.role}) hit</span>{" "}
                <span className="font-mono font-bold text-rose-700">
                  {rf.count}/{rf.limitValue}
                </span>{" "}
                <span className="text-slate-500">
                  {rf.action} per {rf.windowType} from {rf.ipAddress}
                </span>
                <div className="text-[10px] text-slate-400">{formatIST(rf.createdAt)}</div>
              </div>
              {rf.resolved ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Resolved
                </span>
              ) : (
                <button
                  onClick={() => resolveFlag(rf.id)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Mark Reviewed
                </button>
              )}
            </div>
          ))}
          {rateFlags.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">No view-velocity anomalies flagged.</div>
          )}
        </div>
      </div>

      {/* Blocked Attempts Log */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            Blocked Access Attempts (latest 25)
          </h2>
          <p className="text-[11px] text-slate-500">IP denials, missing/revoked devices, and blocked export attempts</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Time (IST)</th>
                <th className="py-2.5 px-4">Reason</th>
                <th className="py-2.5 px-4">IP Address</th>
                <th className="py-2.5 px-4">Path</th>
                <th className="py-2.5 px-4">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {blocked.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">{formatIST(b.createdAt)}</td>
                  <td className="py-2.5 px-4">
                    <span className="rounded-full bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5 text-[10px] font-semibold">
                      {b.reason}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-700">{b.ipAddress}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{b.method} {b.path}</td>
                  <td className="py-2.5 px-4 text-slate-500 max-w-xs truncate">{b.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hash-Chained Audit Log */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Append-Only Audit Log (latest 25)</h2>
          <p className="text-[11px] text-slate-500">
            Cryptographically linked via prevHash → SHA-256(rowHash)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Seq</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">IP / Device</th>
                <th className="py-2.5 px-4">Prev Hash</th>
                <th className="py-2.5 px-4">Row Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {audits.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="py-2 px-4 text-slate-500">#{a.seq}</td>
                  <td className="py-2 px-4 font-sans font-semibold text-slate-900">{a.action}</td>
                  <td className="py-2 px-4 font-sans text-slate-600">{a.actorEmail}</td>
                  <td className="py-2 px-4 text-slate-500">{a.ipAddress}</td>
                  <td className="py-2 px-4 text-slate-400" title={a.prevHash}>{a.prevHash.slice(0, 10)}…</td>
                  <td className="py-2 px-4 text-emerald-700" title={a.rowHash}>{a.rowHash.slice(0, 10)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
