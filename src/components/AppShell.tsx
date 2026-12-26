"use client";

import { useState } from "react";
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
  MessageSquare,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { cn, hasRoleLevel, ROLE_LABELS } from "@/lib/utils";
import { RoleBadge } from "./Badge";
import { ThemeToggle } from "./ThemeToggle";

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
  demoMode?: boolean;
  children: React.ReactNode;
}

export function AppShell({ user, device, ipAddress, demoMode, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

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
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Collapsible Left Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] sticky top-0 h-screen transition-all duration-150",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="h-12 px-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-[8px] bg-[#0F766E] flex items-center justify-center shrink-0">
              <Lock className="h-3.5 w-3.5 text-white" />
            </div>
            {!collapsed && (
              <span className="text-[14px] font-semibold tracking-tight truncate">EduCRM</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-[8px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-[#0F766E] cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {!collapsed && (
            <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              {ROLE_LABELS[user.role] ?? user.role}
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0F766E]",
                  active
                    ? "bg-[#0F766E] text-white"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]",
                  collapsed && "justify-center px-0"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {!collapsed && (
            <div className="pt-4 px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              Public Intake
            </div>
          )}
          <Link
            href="/intake"
            target="_blank"
            title={collapsed ? "Public Lead Form" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] transition-colors duration-150",
              collapsed && "justify-center px-0"
            )}
          >
            <FilePlus2 className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">Lead Form</span>}
          </Link>
          <Link
            href="/chat"
            target="_blank"
            title={collapsed ? "Public Web Chat" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] transition-colors duration-150",
              collapsed && "justify-center px-0"
            )}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">Web Chat</span>}
          </Link>
        </nav>

        {/* User Footer */}
        <div className="p-2.5 border-t border-[var(--border-hairline)]">
          <div className={cn("flex items-center gap-2.5", collapsed && "justify-center")}>
            <div className="h-7 w-7 rounded-[8px] bg-[var(--bg-muted)] border border-[var(--border-strong)] text-[var(--ink-primary)] flex items-center justify-center text-[11px] font-semibold shrink-0">
              {user.name
                .split(" ")
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold truncate">{user.name}</div>
                  <div className="mt-0.5">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1.5 rounded-[8px] text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-500/10 focus-visible:outline-2 focus-visible:outline-[#0F766E] transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim Top Bar */}
        <header className="sticky top-0 z-30 h-12 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/dashboard" className="lg:hidden flex items-center gap-2">
              <div className="h-7 w-7 rounded-[8px] bg-[#0F766E] flex items-center justify-center">
                <Lock className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="font-semibold text-[14px]">EduCRM</span>
            </Link>
            <span className="hidden lg:inline text-[12px] font-medium text-[var(--ink-muted)] truncate">
              {user.teamName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[12px] font-medium text-[var(--ink-secondary)]">
              {user.name}
            </span>
            <ThemeToggle />
            <button
              onClick={handleLogout}
              aria-label="Sign out"
              className="lg:hidden p-1.5 rounded-[8px] border border-[var(--border-hairline)] text-[var(--ink-secondary)]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Persistent Security Strip on every protected screen */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2 text-[var(--ink-secondary)] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
            <span>
              {demoMode
                ? "Demo mode: network and device simulated"
                : "Registered device · Office network · Session audited"}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-muted)]">
            <span>{device ? `${device.label} (${device.deviceCode})` : "Admin office bootstrap"}</span>
            <span>·</span>
            <span>{ipAddress}</span>
          </div>
        </div>

        {/* Mobile Quick Nav */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-3 py-2">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-[8px] px-2.5 py-1 text-[12px] font-medium border",
                  active
                    ? "bg-[#0F766E] text-white border-[#0F766E]"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto motion-enter">
          {children}
        </main>
      </div>
    </div>
  );
}
