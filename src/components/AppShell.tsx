"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Kanban,
  Radio,
  BarChart3,
  ShieldCheck,
  Laptop,
  LogOut,
  FilePlus2,
  Lock,
  Wifi,
} from "lucide-react";
import { cn, hasRoleLevel, ROLE_LABELS } from "@/lib/utils";
import { RoleBadge } from "./Badge";

interface AppShellProps {
  user: {
    name: string;
    email: string;
    role: string;
    teamName: string;
  };
  device?: {
    deviceCode: string;
    label: string;
  } | null;
  ipAddress: string;
  children: React.ReactNode;
}

export function AppShell({ user, device, ipAddress, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { href: "/dashboard", label: "My Desk", icon: LayoutDashboard, minRole: "COUNSELLOR" as const },
    { href: "/students", label: "Students", icon: Users, minRole: "COUNSELLOR" as const },
    { href: "/pipeline", label: "Pipeline", icon: Kanban, minRole: "COUNSELLOR" as const },
    { href: "/gateway", label: "Omnichannel Hub", icon: Radio, minRole: "COUNSELLOR" as const },
    { href: "/analytics", label: "Analytics", icon: BarChart3, minRole: "TEAM_LEAD" as const },
    { href: "/admin/security", label: "Security Console", icon: ShieldCheck, minRole: "ADMIN" as const },
    { href: "/admin/devices", label: "Device Trust", icon: Laptop, minRole: "ADMIN" as const },
  ].filter((item) => hasRoleLevel(user.role, item.minRole));

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex bg-[#f6f7f9]">
      {/* Fixed Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm">
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">EduCRM</div>
            <div className="text-[10px] font-medium text-emerald-700 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Zero-Egress Active
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-5 px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            External Intake
          </div>
          <Link
            href="/intake"
            target="_blank"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <FilePlus2 className="h-4 w-4 shrink-0" />
            <span>Public Lead Form</span>
          </Link>
          <Link
            href="/chat"
            target="_blank"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <Radio className="h-4 w-4 shrink-0" />
            <span>Public Web Chat</span>
          </Link>
        </nav>

        {/* Zero-egress device & IP status card */}
        <div className="mx-3 mb-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-900">
            <span className="flex items-center gap-1.5">
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              Office Verified
            </span>
            <span className="font-mono text-[10px] text-emerald-700">{ipAddress}</span>
          </div>
          <div className="text-[10px] text-emerald-800/80 truncate">
            {device ? `Device: ${device.label} (${device.deviceCode})` : "Admin bootstrap session"}
          </div>
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-100">
          <div className="flex items-center gap-2.5 px-1.5 py-1.5">
            <div className="h-8 w-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {user.name
                .split(" ")
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{user.name}</div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <RoleBadge role={user.role} />
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-slate-900 flex items-center justify-center">
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <span className="font-bold text-sm">EduCRM</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-600">{ROLE_LABELS[user.role]}</span>
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Mobile quick nav */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto bg-white border-b border-slate-200 px-3 py-2">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-xs font-medium",
                  active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
