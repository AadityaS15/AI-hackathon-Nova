"use client";

import { useEffect, useState, useCallback } from "react";
import { Laptop, CheckCircle2, Ban, Clock } from "lucide-react";
import { formatIST } from "@/lib/utils";

interface DeviceRow {
  id: string;
  deviceCode: string;
  label: string;
  hostname: string;
  status: "PENDING" | "APPROVED" | "REVOKED";
  requestedByEmail: string;
  registeredIp: string;
  lastIp: string;
  approvedAt: string | null;
  revokedAt: string | null;
  lastSeenAt: string;
  createdAt: string;
  approvedBy: { name: string } | null;
}

export function DevicesAdminClient() {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/devices", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setDevices(d.devices ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id: string, action: "APPROVE" | "REVOKE") => {
    setBusyId(id);
    try {
      await fetch("/api/admin/devices", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id,
          action,
          reason: action === "REVOKE" ? "Revoked via Device Trust Console" : undefined,
        }),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (status: DeviceRow["status"]) => {
    if (status === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 text-[10px] font-semibold">
          <CheckCircle2 className="h-3 w-3" /> APPROVED
        </span>
      );
    }
    if (status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 px-2.5 py-0.5 text-[10px] font-semibold">
          <Clock className="h-3 w-3" /> PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-0.5 text-[10px] font-semibold">
        <Ban className="h-3 w-3" /> REVOKED
      </span>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Registered Office Workstations</h2>
          <p className="text-[11px] text-slate-500">
            Tokens are issued as httpOnly cookies ONLY after approval and stored strictly SHA-256 hashed server-side.
          </p>
        </div>
        <button
          onClick={load}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">Loading device registry…</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {devices.map((d) => (
            <div key={d.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <Laptop className="h-4 w-4 text-slate-700" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{d.label}</span>
                    <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                      {d.deviceCode}
                    </span>
                    {statusBadge(d.status)}
                  </div>
                  <div className="text-xs text-slate-600">
                    Requested by <strong>{d.requestedByEmail}</strong> · {d.hostname}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Reg IP: {d.registeredIp} · Last IP: {d.lastIp} · Seen: {formatIST(d.lastSeenAt)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {d.status !== "APPROVED" && (
                  <button
                    disabled={busyId === d.id}
                    onClick={() => act(d.id, "APPROVE")}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 py-2 cursor-pointer disabled:opacity-50"
                  >
                    Approve Device
                  </button>
                )}
                {d.status !== "REVOKED" && (
                  <button
                    disabled={busyId === d.id}
                    onClick={() => act(d.id, "REVOKE")}
                    className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold px-3.5 py-2 cursor-pointer disabled:opacity-50"
                  >
                    Revoke &amp; Kill Sessions
                  </button>
                )}
              </div>
            </div>
          ))}
          {devices.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500">
              No devices registered yet. Open <code>/register-device</code> from an office browser.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
