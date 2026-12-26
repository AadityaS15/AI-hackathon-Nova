import Link from "next/link";
import { requirePageAuth } from "@/lib/auth";
import { DevicesAdminClient } from "@/components/DevicesAdminClient";

export default async function DevicesAdminPage() {
  const ctx = await requirePageAuth({ minRole: "ADMIN", allowAdminWithoutDevice: true });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Device Trust Queue</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Approve office workstations to issue server-hashed httpOnly device cookies, or revoke compromised devices instantly.
          </p>
        </div>
        {!ctx.deviceApproved && (
          <Link
            href="/register-device"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2"
          >
            Register This Browser Too →
          </Link>
        )}
      </div>

      <DevicesAdminClient />
    </div>
  );
}
