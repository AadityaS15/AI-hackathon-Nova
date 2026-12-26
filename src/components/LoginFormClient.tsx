"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, AlertCircle, ArrowRight, Laptop, Fingerprint, FlaskConical } from "lucide-react";

interface DemoAccount {
  role: string;
  email: string;
  password: string;
  note: string;
}

export function LoginFormClient({
  demoMode,
  demoAccounts,
}: {
  demoMode: boolean;
  demoAccounts: DemoAccount[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsDevice, setNeedsDevice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsDevice(false);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        if (String(data.reason || "").startsWith("DEVICE_")) {
          setNeedsDevice(true);
        }
      } else {
        router.push(data.redirectTo || "/dashboard");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Brand / Security Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-950 text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(16,185,129,0.16),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(99,102,241,0.14),transparent_45%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight">EduCRM</div>
            <div className="text-[11px] text-emerald-400">Zero-Egress Admission Intelligence</div>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h2 className="text-4xl font-bold tracking-tight leading-tight">
            No student number ever leaves the office.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built for Indian universities preparing for the DPDP Act 2027 (₹250 Cr penalty regime).
            Every call, WhatsApp, SMS, email, web chat, video session, and walk-in flows through one
            masked gateway.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { label: "Encryption", value: "AES-256-GCM" },
              { label: "Audit Trail", value: "SHA-256 Chain" },
              { label: "Device Gate", value: "httpOnly Hash" },
              { label: "Bulk Export", value: "Disabled (0)" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">{stat.label}</div>
                <div className="text-sm font-bold text-white mt-0.5">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          NOVA &apos;26 AI Hackathon · IIM Bangalore · DPDP Act 2027 Ready
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-[#f6f7f9]">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Staff Sign In</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Office network &amp; approved device enforced
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                Protected
              </span>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {needsDevice && (
                  <Link
                    href="/register-device"
                    className="inline-flex items-center gap-1.5 font-semibold text-rose-900 underline underline-offset-2"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    Register this workstation now
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  University Staff Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@educrm.in"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? "Verifying device & credentials…" : "Sign in securely"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <Link
                href="/register-device"
                className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium"
              >
                <Fingerprint className="h-3.5 w-3.5" />
                Register device
              </Link>
              {demoMode && (
                <Link
                  href="/security-lab"
                  className="inline-flex items-center gap-1 text-indigo-700 hover:text-indigo-900 font-semibold"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Security Lab
                </Link>
              )}
              <Link href="/chat" className="text-slate-500 hover:text-slate-900">
                Web chat →
              </Link>
            </div>
          </div>

          {/* Seeded Role Directory — shown ONLY when DEMO_MODE is enabled */}
          {demoMode && (
            <div className="rounded-2xl border border-indigo-200 bg-white p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 mb-2.5 flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5" />
                Demo Mode Accounts (click to autofill)
              </div>
              <div className="grid gap-1.5">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                    }}
                    className="flex items-center justify-between text-left rounded-lg border border-transparent hover:border-slate-200 hover:bg-slate-50 px-2.5 py-1.5 transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="text-xs font-semibold text-slate-900">{acc.role}</span>
                      <span className="text-[11px] text-slate-500 ml-2 font-mono">{acc.email}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 hidden sm:inline">{acc.note}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
