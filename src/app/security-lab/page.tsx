import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { isDemoMode } from "@/lib/demo-mode";
import { SecurityLabClient } from "@/components/SecurityLabClient";

export const dynamic = "force-dynamic";

export default function SecurityLabPage() {
  if (!isDemoMode()) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#f6f7f9] py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 flex items-center justify-center">
              <Lock className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                EduCRM Security Lab
              </h1>
              <p className="text-xs text-slate-500">
                Public zero-egress verification playground (DEMO_MODE enabled)
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800"
          >
            Staff Sign-In →
          </Link>
        </div>

        <SecurityLabClient />
      </div>
    </div>
  );
}
