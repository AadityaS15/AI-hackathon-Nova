"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Laptop, ShieldCheck, Clock, CheckCircle2, AlertCircle, Lock, ArrowRight } from "lucide-react";

interface DeviceStatusResponse {
  ipAddress: string;
  ipAllowed: boolean;
  matchedRule: string | null;
  state: "UNREGISTERED" | "PENDING" | "READY_TO_CLAIM" | "APPROVED" | "REVOKED";
  device: {
    id: string;
    deviceCode: string;
    label: string;
    status: string;
    registeredIp: string;
  } | null;
}

export default function RegisterDevicePage() {
  const router = useRouter();
  const [status, setStatus] = useState<DeviceStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [hostname, setHostname] = useState("");
  const [email, setEmail] = useState("");

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/devices/status", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as DeviceStatusResponse;
        setStatus(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const id = window.setInterval(fetchStatus, 5000);
    return () => window.clearInterval(id);
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/devices/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label,
          hostname: hostname || "Admissions Browser Workstation",
          requestedByEmail: email,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit device registration.");
      } else {
        await fetchStatus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaim = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/devices/claim", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not claim approved device token.");
      } else {
        await fetchStatus();
        router.push("/login");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 flex items-center justify-center">
              <Lock className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Office Device Registration</h1>
              <p className="text-xs text-slate-500">Bound to office network & httpOnly token hash</p>
            </div>
          </div>
          {status?.ipAllowed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Office IP
            </span>
          )}
        </div>

        {status && (
          <div className="mb-5 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs flex items-center justify-between">
            <span className="text-slate-600">Detected IP</span>
            <span className="font-mono font-semibold text-slate-900">
              {status.ipAddress}
              {status.matchedRule ? ` · ${status.matchedRule}` : ""}
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Checking device trust status…</div>
        ) : status?.state === "APPROVED" && status.device ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-emerald-900">Device Approved & Bound</div>
                <div className="text-xs text-emerald-800 mt-1">
                  <strong>{status.device.label}</strong> ({status.device.deviceCode}) carries a valid
                  server-hashed httpOnly device token.
                </div>
              </div>
            </div>
            <Link
              href="/login"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 transition-colors"
            >
              Proceed to Sign In <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : status?.state === "READY_TO_CLAIM" && status.device ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-emerald-900">Administrator Approved!</div>
                <div className="text-xs text-emerald-800 mt-1">
                  Your request for <strong>{status.device.label}</strong> ({status.device.deviceCode})
                  has been approved. Claim your one-time httpOnly device token now.
                </div>
              </div>
            </div>
            <button
              onClick={handleClaim}
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-2.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Issuing token…" : "Claim Device Token & Sign In"}
            </button>
          </div>
        ) : status?.state === "PENDING" && status.device ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
              <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-amber-900">Awaiting Administrator Approval</div>
                <div className="text-xs text-amber-800 mt-1">
                  Device <strong>{status.device.label}</strong> ({status.device.deviceCode}) is in the
                  Admin Device Trust queue. This screen checks automatically every 5 seconds.
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-500 text-center">
              Administrator?{" "}
              <Link href="/login" className="text-slate-900 font-semibold underline underline-offset-2">
                Sign in from office network to approve
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Workstation Label
              </label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="e.g. Bengaluru Admissions Desk #04"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Hostname / Asset Tag (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. IIMB-ADM-04"
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Staff Email
              </label>
              <input
                type="email"
                required
                placeholder="priya@educrm.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Laptop className="h-4 w-4" />
              {submitting ? "Submitting request…" : "Request Office Device Approval"}
            </button>

            <div className="pt-2 text-center text-xs text-slate-500">
              Already registered or setting up as Admin?{" "}
              <Link href="/login" className="font-semibold text-slate-900 underline underline-offset-2">
                Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
