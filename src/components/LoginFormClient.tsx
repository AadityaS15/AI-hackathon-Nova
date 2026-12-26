"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, AlertCircle, ArrowRight, Laptop, Fingerprint, FlaskConical } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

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
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col">
      <header className="h-12 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-[8px] bg-[#0F766E] flex items-center justify-center">
            <Lock className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-[14px] font-semibold">EduCRM</span>
          <span className="hidden sm:inline text-[12px] text-[var(--ink-muted)]">
            · Zero-Egress Admission CRM
          </span>
        </div>
        <div className="flex items-center gap-2">
          {demoMode && (
            <Link
              href="/security-lab"
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1 text-[12px] font-medium"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Security Lab
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-4">
          <div className="surface p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-[20px] font-semibold tracking-tight">Staff Sign In</h1>
                <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
                  Office network &amp; approved device enforced
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3 w-3" />
                Protected
              </span>
            </div>

            {error && (
              <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 p-3 text-[12px] text-rose-700 dark:text-rose-300 space-y-1.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {needsDevice && (
                  <Link
                    href="/register-device"
                    className="inline-flex items-center gap-1.5 font-semibold underline"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    Register this workstation
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
                  Staff Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@educrm.in"
                  className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#0F766E] hover:bg-[#0d5e58] text-white text-[13px] font-medium py-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? "Verifying…" : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <Link
                href="/register-device"
                className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-medium"
              >
                <Fingerprint className="h-3.5 w-3.5" />
                Register device
              </Link>
              <Link href="/chat" className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
                Public web chat →
              </Link>
            </div>
          </div>

          {/* Seeded Role Directory — shown ONLY when DEMO_MODE is enabled */}
          {demoMode && (
            <div className="surface p-4 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5" />
                Demo Mode Accounts (click to autofill)
              </div>
              <div className="grid gap-1">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                    }}
                    className="flex items-center justify-between text-left rounded-[6px] border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] px-2.5 py-1.5 transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="text-[12px] font-semibold">{acc.role}</span>
                      <span className="text-[11px] text-[var(--ink-muted)] ml-2 font-mono">{acc.email}</span>
                    </div>
                    <span className="text-[11px] text-[var(--ink-muted)] hidden sm:inline">{acc.note}</span>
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
