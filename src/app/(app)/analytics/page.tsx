import { requirePageAuth } from "@/lib/auth";
import { AnalyticsClient } from "@/components/AnalyticsClient";

export default async function AnalyticsPage() {
  await requirePageAuth({ minRole: "TEAM_LEAD" });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Manager &amp; Team Lead Analytics
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Aggregate funnel conversion, channel attribution, DPDP consent health, and workload balance.
          Zero raw PII exposed.
        </p>
      </div>
      <AnalyticsClient />
    </div>
  );
}
