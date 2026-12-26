import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { isDemoMode } from "@/lib/demo-mode";
import { SecurityLabClient } from "@/components/SecurityLabClient";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default function SecurityLabPage() {
  if (!isDemoMode()) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[8px] bg-[#0F766E] flex items-center justify-center">
              <Lock className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight">EduCRM Security Lab</h1>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Public zero-egress verification playground (DEMO_MODE)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] px-3 py-1.5 text-[13px] font-medium"
            >
              Staff Login →
            </Link>
          </div>
        </div>

        <SecurityLabClient />
      </div>
    </div>
  );
}
