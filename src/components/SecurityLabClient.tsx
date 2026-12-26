"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ShieldBan,
  Laptop,
  WifiOff,
  AlertTriangle,
  FileX2,
  Link2,
  ArrowRight,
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

const SEGMENTS: Array<{ key: SimState; label: string; sub: string; icon: React.ReactNode }> = [
  {
    key: "office_registered",
    label: "Office · Registered",
    sub: "127.0.0.1 + device cookie",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  {
    key: "office_unregistered",
    label: "Office · Unregistered",
    sub: "127.0.0.1 + no device",
    icon: <Laptop className="h-3.5 w-3.5" />,
  },
  {
    key: "outside_office",
    label: "Outside Office",
    sub: "203.0.113.99 (external)",
    icon: <WifiOff className="h-3.5 w-3.5" />,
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

  const allowed = data?.decision.allow ?? false;

  return (
    <div className="space-y-4">
      {/* Honesty Notice */}
      <div className="rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 flex items-start gap-3 text-[13px]">
        <FlaskConical className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <div>
          <strong>Simulated Input · Real Logic:</strong> Your browser&apos;s network/device state is
          simulated via a signed <code className="text-[12px]">httpOnly</code> cookie and evaluated by
          the <strong>exact same production gate</strong>, <strong>export blocker</strong>, and{" "}
          <strong>SHA-256 audit chain verifier</strong>.
        </div>
      </div>

      {error && (
        <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Segmented Control + Large ALLOW / BLOCK Showpiece */}
      <section className="surface p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold">Zero-Egress Network &amp; Device Gate</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Select a simulated workstation state to test the live middleware + database gate.
            </p>
          </div>

          {/* 3-State Segmented Control */}
          <div
            role="tablist"
            aria-label="Simulated workstation state"
            className="inline-grid grid-cols-1 sm:grid-cols-3 gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
          >
            {SEGMENTS.map((seg) => {
              const active = data?.state === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={busy}
                  onClick={() => switchState(seg.key)}
                  className={`flex items-center gap-2 rounded-[6px] px-3 py-2 text-left transition-colors duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                    active
                      ? "bg-[#0F766E] text-white"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {seg.icon}
                  <div>
                    <div className="text-[12px] font-semibold leading-tight">{seg.label}</div>
                    <div className={`text-[11px] font-mono ${active ? "text-teal-100" : "text-[var(--ink-muted)]"}`}>
                      {seg.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Large ALLOW / BLOCK Banner */}
        {!data ? (
          <div className="h-28 rounded-[8px] bg-[var(--bg-subtle)] animate-pulse" />
        ) : (
          <div
            className={`rounded-[8px] border p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
              allowed
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-rose-500/40 bg-rose-500/10"
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`h-11 w-11 rounded-[8px] flex items-center justify-center shrink-0 ${
                  allowed ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
                }`}
              >
                {allowed ? <ShieldCheck className="h-6 w-6" /> : <ShieldBan className="h-6 w-6" />}
              </div>
              <div>
                <div
                  className={`text-[28px] font-bold tracking-tight leading-none ${
                    allowed ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {allowed ? "ALLOW" : "BLOCK"}
                </div>
                <div className="text-[13px] font-medium mt-1.5">
                  {allowed
                    ? `Office IP (${data.decision.ipAddress}) + Approved Device (${data.decision.deviceCode})`
                    : `Denied with ${data.decision.reason} from ${data.decision.ipAddress}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[12px] font-mono shrink-0">
              <div>
                <div className="text-[11px] font-sans text-[var(--ink-muted)]">IP Allowlist</div>
                <div className={data.decision.ipAllowed ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-rose-700 dark:text-rose-400 font-semibold"}>
                  {data.decision.ipAllowed ? "MATCHED" : "DENIED"}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-[var(--ink-muted)]">Device Token</div>
                <div className={data.decision.deviceApproved ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-rose-700 dark:text-rose-400 font-semibold"}>
                  {data.decision.deviceApproved ? "APPROVED" : "MISSING"}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Clear Audit-Log Panel */}
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[12px] font-semibold flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-[#0F766E]" />
              Live AuditLog Entry Committed
            </span>
            {data?.auditEntry && (
              <span className="text-[12px] font-mono text-[var(--ink-muted)]">
                seq #{data.auditEntry.seq} · {data.auditEntry.action}
              </span>
            )}
          </div>
          {data?.auditEntry ? (
            <div className="grid sm:grid-cols-3 gap-2 text-[12px] font-mono">
              <div>
                <span className="text-[var(--ink-muted)]">IP: </span>
                <span>{data.auditEntry.ipAddress}</span>
              </div>
              <div className="truncate">
                <span className="text-[var(--ink-muted)]">prevHash: </span>
                <span>{data.auditEntry.prevHash.slice(0, 16)}…</span>
              </div>
              <div className="truncate">
                <span className="text-[var(--ink-muted)]">rowHash: </span>
                <span className="text-[#0F766E] font-semibold">{data.auditEntry.rowHash.slice(0, 16)}…</span>
              </div>
            </div>
          ) : (
            <div className="text-[12px] text-[var(--ink-muted)]">
              Switch any simulation state above to write and inspect a live hash-chained audit row.
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[13px] font-medium px-3.5 py-2"
          >
            Test /students Gate <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium px-3.5 py-2"
          >
            Staff Login
          </Link>
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium px-3.5 py-2"
          >
            Public Web Chat
          </Link>
        </div>
      </section>

      {/* Export Test + In-Memory Tamper Simulation */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="surface p-5 space-y-3">
          <div>
            <h2 className="text-[14px] font-semibold flex items-center gap-1.5">
              <FileX2 className="h-4 w-4 text-rose-600" />
              Try an Export Endpoint
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              Sends a real <code className="text-[11px]">GET /api/students/export</code> request through middleware.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={tryExport}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-medium px-3.5 py-2 cursor-pointer disabled:opacity-60"
          >
            <FileX2 className="h-4 w-4" />
            Request /api/students/export
          </button>

          {exportRes && (
            <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 p-3.5 text-[12px] font-mono space-y-1.5">
              <div className="font-sans font-semibold text-rose-700 dark:text-rose-300">
                HTTP {exportRes.status} — Blocked &amp; Logged
              </div>
              <pre className="whitespace-pre-wrap text-[11px]">{JSON.stringify(exportRes.body, null, 2)}</pre>
              {exportRes.log && (
                <div className="pt-1.5 border-t border-rose-500/20 text-[11px]">
                  BlockedAttemptLog: {exportRes.log.id} ({exportRes.log.reason})
                </div>
              )}
            </div>
          )}
        </section>

        <section className="surface p-5 space-y-3">
          <div>
            <h2 className="text-[14px] font-semibold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Simulate Audit Chain Tampering
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              Mutates an in-memory copy (database untouched) and runs the real SHA-256 verifier.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={simulateTamper}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[13px] font-medium px-3.5 py-2 cursor-pointer disabled:opacity-60"
          >
            <AlertTriangle className="h-4 w-4" />
            Simulate Tampering
          </button>

          {tamper && (
            <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-[12px] font-mono space-y-1">
              <div className="text-emerald-700 dark:text-emerald-400">
                Real DB chain: VALID ({tamper.original.totalChecked} rows, untouched)
              </div>
              <div className="text-rose-700 dark:text-rose-400 font-semibold">
                Tampered copy: BROKEN AT SEQ #{tamper.tampered.brokenAtSeq}
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Row #{tamper.mutatedRow.seq}: &quot;{tamper.mutatedRow.originalAction}&quot; → &quot;{tamper.mutatedRow.alteredAction}&quot;
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-400">{tamper.tampered.brokenReason}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
