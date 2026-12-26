import { requirePageAuth } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { AppShell } from "@/components/AppShell";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requirePageAuth({ allowAdminWithoutDevice: true });

  return (
    <AppShell
      user={{
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.user.role,
        teamName: ctx.user.teamName,
      }}
      device={ctx.device}
      ipAddress={ctx.ipAddress}
      demoMode={isDemoMode()}
    >
      {children}
    </AppShell>
  );
}
