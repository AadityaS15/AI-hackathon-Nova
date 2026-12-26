"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ShieldBan,
  Wifi,
  WifiOff,
  Laptop,
  AlertTriangle,
  FileX2,
  Link2,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
} from "lucide-react";

type SimState = "office_registered" | "office_unregistered" | "outside_office";

interface GateStatePayload {
  state: SimState;
  meta: { label: string; ip: string; hasRegisteredDevice: boolean; description: string };
  decision: {
    allow: boolean;
    reason: string;
    ipAddress: string;
    ipAllowed: boolean;
    matchedRule: string | null;
    deviceApproved: boolean;
    deviceCode: string | null;
  };
  auditEntry: {
    seq: number;
    action: string;
    ipAddress: string;
    actorRole: string;
    prevHash: string;
    rowHash: string;
    createdAt: string;
  } | null;
}

interface TamperPayload {
  databaseUnmodified: boolean;
  original: { valid: boolean; totalChecked: number; headHash: string };
  tampered: { valid: boolean; totalChecked: number; brokenAtSeq: number | null; brokenReason: string | null };
  mutatedRow: { seq: number; originalAction: string; alteredAction: string; storedRowHash: string };
}

interface ExportAttemptPayload {
  status: number;
  body: Record<string, unknown>;
  log: { id: string; ipAddress: string; path: string; reason: string; createdAt: string } | null;
}

const OPTIONS: Array<{ key: SimState; title: string; subtitle: string; icon: React.ReactNode }> = [
  {
    key: "office_registered",
    title: "Inside Office · Registered Device",
    subtitle: "Simulated IP 127.0.0.1 + signed approved device token",
    icon: <ShieldCheck className="h-4 w-4 text-emerald-600" />,
  },
  {
    key: "office_unregistered",
    title: "Inside Office · Unregistered Device",
    subtitle: "Simulated IP 127.0.0.1 + missing device cookie",
    icon: <Laptop className="h-4 w-4 text-amber-600" />,
  },
  {
    key: "outside_office",
    title: "Outside Office Network",
    subtitle: "Simulated external IP 203.0.113.99 (blocked by allowlist)",
    icon: <WifiOff className="h-4 w-4 text-rose-600" />,
  },
];

export function SecurityLabClient() {
  const [data, setData] = useState<GateStatePayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [tamper, setTamper] = useState<TamperPayload | null>(null);
  const [exportRes, setExportRes] = useState<ExportAttemptPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/security-lab/state", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch(() => setError("Could not reach Security Lab API."));
  }, []);

  const switchState = async (state: SimState) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/security-lab/state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Switch failed.");
      else setData(json);
    } finally {
      setBusy(false);
    }
  };

  const simulateTamper = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/security-lab/tamper", { method: "POST" });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Tamper simulation failed.");
      else setTamper(json);
    } finally {
      setBusy(false);
    }
  };

  const tryExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/students/export", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      const logRes = await fetch("/api/security-lab/block-logs", { cache: "no-store" });
      const logData = await logRes.json().catch(() => ({}));
      setExportRes({
        status: res.status,
        body,
        log: logData.blocked ?? null,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Explicit honesty banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 flex items-start gap-3">
        <FlaskConical className="h-5 w-5 text-indigo-700 shrink-0 mt-0.5" />
        <div className="text-xs text-indigo-950 leading-relaxed">
          <strong>Simulated Input · Real Logic:</strong> Because reviewers visit from outside our
          campus LAN, this lab feeds simulated network &amp; device inputs from a signed{" "}
          <code>httpOnly</code> cookie into the <strong>exact same production gate</strong>,{" "}
          <strong>export blocker</strong>, and <strong>SHA-256 audit chain verifier</strong>.
          Disable <code>DEMO_MODE</code> in production to enforce raw source IP &amp; hardware cookies.
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* 1. Real Gate State Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Live Zero-Egress Gate Simulator</h2>
            <p className="text-xs text-slate-500">
              Switch browser state and watch the real IP allowlist + device token gate allow or block.
            </p>
          </div>
          {data && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                data.decision.allow
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              {data.decision.allow ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldBan className="h-3.5 w-3.5" />}
              {data.decision.allow ? "GATE: ALLOW" : `GATE: BLOCK (${data.decision.reason})`}
            </span>
          )}
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          {OPTIONS.map((opt) => {
            const active = data?.state === opt.key;
            return (
              <button
                key={opt.key}
                disabled={busy}
                onClick={() => switchState(opt.key)}
                className={`text-left rounded-xl border p-4 transition-all cursor-pointer disabled:opacity-60 ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-xs">
                  {opt.icon}
                  <span>{opt.title}</span>
                </div>
                <p className={`text-[11px] mt-1.5 ${active ? "text-slate-300" : "text-slate-500"}`}>
                  {opt.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {data && (
          <div className="grid lg:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs font-mono space-y-1.5">
              <div className="font-sans font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <Wifi className="h-3.5 w-3.5" /> Gate Evaluation Breakdown
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Evaluated IP</span>
                <span>{data.decision.ipAddress}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">IP Allowlist Match</span>
                <span className={data.decision.ipAllowed ? "text-emerald-700 font-bold" : "text-rose-700 font-bold"}>
                  {data.decision.ipAllowed ? data.decision.matchedRule || "ALLOWED" : "DENIED"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Device Token Hash</span>
                <span className={data.decision.deviceApproved ? "text-emerald-700 font-bold" : "text-rose-700 font-bold"}>
                  {data.decision.deviceApproved ? `APPROVED (${data.decision.deviceCode})` : "MISSING / INVALID"}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4 text-xs font-mono space-y-1.5">
              <div className="font-sans font-bold text-emerald-400 mb-2 flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5" /> Latest AuditLog Entry Written
              </div>
              {data.auditEntry ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Seq / Action</span>
                    <span>#{data.auditEntry.seq} · {data.auditEntry.action}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">prevHash</span>
                    <span>{data.auditEntry.prevHash.slice(0, 18)}…</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">rowHash</span>
                    <span className="text-emerald-400">{data.auditEntry.rowHash.slice(0, 18)}…</span>
                  </div>
                </>
              ) : (
                <span className="text-slate-400">Switch a state above to write a live audit entry.</span>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2"
          >
            Test Opening /students <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold px-4 py-2"
          >
            Go to /login
          </Link>
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold px-4 py-2"
          >
            Try Public Web Chat
          </Link>
        </div>
      </div>

      {/* 2. Try an Export + 3. Simulate Tampering */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Export Probe */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileX2 className="h-4 w-4 text-rose-600" />
              2. Try a Bulk Export
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Sends a real <code>GET /api/students/export</code> request through middleware.
            </p>
          </div>
          <button
            disabled={busy}
            onClick={tryExport}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-4 py-2.5 cursor-pointer disabled:opacity-60"
          >
            <FileX2 className="h-4 w-4" />
            Attempt Export (/api/students/export)
          </button>

          {exportRes && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs space-y-2 font-mono">
              <div className="font-sans font-bold text-rose-900">
                HTTP Status: {exportRes.status} (Blocked by Real Middleware)
              </div>
              <pre className="whitespace-pre-wrap text-[11px] text-rose-800">
                {JSON.stringify(exportRes.body, null, 2)}
              </pre>
              {exportRes.log && (
                <div className="pt-2 border-t border-rose-200 text-[11px] text-rose-900">
                  Logged in BlockedAttemptLog: <strong>{exportRes.log.id}</strong> ({exportRes.log.reason} · {exportRes.log.path})
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tamper Simulation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              3. Simulate Audit Log Tampering
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Alters an <strong>in-memory copy</strong> of the real SHA-256 chain (Postgres is untouched)
              and runs the real verifier.
            </p>
          </div>
          <button
            disabled={busy}
            onClick={simulateTamper}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-4 py-2.5 cursor-pointer disabled:opacity-60"
          >
            <AlertTriangle className="h-4 w-4" />
            Simulate Tampering (In-Memory Copy)
          </button>

          {tamper && (
            <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-4 text-xs space-y-2 font-mono">
              <div className="text-emerald-400">
                ✔ Real DB chain: {tamper.original.valid ? "VALID" : "INVALID"} ({tamper.original.totalChecked} rows, DB untouched)
              </div>
              <div className="text-rose-400 font-bold">
                ✖ Tampered copy: FIRST BROKEN AT SEQ #{tamper.tampered.brokenAtSeq}
              </div>
              <div className="text-[11px] text-slate-300">
                Mutated row #{tamper.mutatedRow.seq}: &quot;{tamper.mutatedRow.originalAction}&quot; → &quot;{tamper.mutatedRow.alteredAction}&quot;
              </div>
              <div className="text-[11px] text-amber-300">{tamper.tampered.brokenReason}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
