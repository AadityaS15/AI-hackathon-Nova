import { requirePageAuth } from "@/lib/auth";
import { SecurityConsoleClient } from "@/components/SecurityConsoleClient";

export default async function SecurityConsolePage() {
  await requirePageAuth({ minRole: "ADMIN", allowAdminWithoutDevice: true });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Security &amp; Governance Console
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage the office IP allowlist, inspect blocked attempts and velocity flags, and verify
          the SHA-256 audit hash chain live.
        </p>
      </div>
      <SecurityConsoleClient />
    </div>
  );
}
