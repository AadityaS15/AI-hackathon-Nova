import { isDemoMode } from "@/lib/demo-mode";
import { LoginFormClient } from "@/components/LoginFormClient";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const demoMode = isDemoMode();
  const adminPass = process.env.DEMO_ADMIN_PASSWORD || "Admin@EduCRM2026!";
  const staffPass = process.env.DEMO_STAFF_PASSWORD || "Staff@EduCRM2026!";

  const demoAccounts = demoMode
    ? [
        { role: "Counsellor", email: "priya.nair@educrm.in", password: staffPass, note: "My Desk & 7-channel hub" },
        { role: "Team Lead", email: "rohan.mehta@educrm.in", password: staffPass, note: "Pipeline & reassignment" },
        { role: "Manager", email: "ananya.iyer@educrm.in", password: staffPass, note: "Funnel & channel analytics" },
        { role: "Admin", email: "admin@educrm.in", password: adminPass, note: "Security console & audit" },
      ]
    : [];

  return <LoginFormClient demoMode={demoMode} demoAccounts={demoAccounts} />;
}
