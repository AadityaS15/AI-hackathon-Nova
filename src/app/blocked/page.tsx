import Link from "next/link";
import { headers } from "next/headers";
import { ShieldBan, Laptop, WifiOff, FileX2, ArrowRight, Lock } from "lucide-react";
import { extractClientIp } from "@/lib/ip";

const REASON_COPY: Record<
  string,
  {
    title: string;
    subtitle: string;
    description: string;
    tone: "red" | "amber";
    showRegister: boolean;
  }
> = {
  IP_NOT_ALLOWED: {
    title: "Access Blocked — Outside Office Network",
    subtitle: "Your IP address is not in the admin-approved office allowlist.",
    description:
      "Under EduCRM's Zero-Egress & DPDP Act 2027 controls, student records and staff sign-in are strictly restricted to registered office networks. This blocked attempt has been permanently logged in the tamper-evident audit chain.",
    tone: "red",
    showRegister: false,
  },
  DEVICE_MISSING: {
    title: "Unregistered Office Device",
    subtitle: "You are on the office network, but this browser holds no approved device token.",
    description:
      "To prevent data leaving on personal laptops or phones, every browser must hold an httpOnly device token issued only after an administrator approves its registration from inside the office.",
    tone: "amber",
    showRegister: true,
  },
  DEVICE_INVALID: {
    title: "Invalid Device Token",
    subtitle: "The device token presented does not match any active server-side hash.",
    description:
      "Your device cookie may be stale or rotated. Register this workstation again to request fresh administrator approval.",
    tone: "amber",
    showRegister: true,
  },
  DEVICE_PENDING: {
    title: "Device Awaiting Admin Approval",
    subtitle: "This workstation has requested access and is in the approval queue.",
    description:
      "An EduCRM Administrator must approve your device from the Device Trust Console before student data can be opened. Once approved, return to the registration page to claim your encrypted httpOnly device cookie.",
    tone: "amber",
    showRegister: true,
  },
  DEVICE_REVOKED: {
    title: "Device Access Revoked",
    subtitle: "An administrator has permanently revoked this device token.",
    description:
      "All active sessions bound to this device have been terminated. Contact IT Security if you believe this was done in error.",
    tone: "red",
    showRegister: false,
  },
  EXPORT_ATTEMPT: {
    title: "Bulk Export Prohibited",
    subtitle: "EduCRM has no export or download endpoints anywhere in the system.",
    description:
      "This attempt to access a prohibited export path has been blocked and recorded in the append-only SHA-256 audit log.",
    tone: "red",
    showRegister: false,
  },
  GATE_UNAVAILABLE: {
    title: "Security Gate Unavailable (Fail-Closed)",
    subtitle: "EduCRM could not verify your office IP and device token with PostgreSQL.",
    description:
      "By design, EduCRM fails closed — no student data is served unless database verification succeeds. Ensure DATABASE_URL is configured and seeded.",
    tone: "red",
    showRegister: false,
  },
};

export default async function BlockedPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; ref?: string }>;
}) {
  const sp = await searchParams;
  const reason = sp.reason || "IP_NOT_ALLOWED";
  const ref = sp.ref || null;
  const headerStore = await headers();
  const clientIp = extractClientIp(headerStore);
  const copy = REASON_COPY[reason] ?? REASON_COPY.IP_NOT_ALLOWED;
  const isRed = copy.tone === "red";

  const Icon =
    reason === "IP_NOT_ALLOWED"
      ? WifiOff
      : reason === "EXPORT_ATTEMPT"
        ? FileX2
        : copy.showRegister
          ? Laptop
          : ShieldBan;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-xl w-full rounded-2xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-9 w-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center">
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">EduCRM Zero-Egress Gate</div>
            <div className="text-[11px] text-slate-400">DPDP Act 2027 · Hardware & Network Binding</div>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold mb-4 ${
            isRed
              ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-300"
          }`}
        >
          <Icon className="h-3.5 w-3.5" />
          <span>{reason}</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">{copy.title}</h1>
        <p className="mt-2 text-sm font-medium text-slate-300">{copy.subtitle}</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">{copy.description}</p>

        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs space-y-2 font-mono">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Observed Client IP</span>
            <span className="text-slate-200">{clientIp}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Audit Reference</span>
            <span className="text-slate-200 truncate">{ref ?? "logged-on-request"}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Timestamp (UTC)</span>
            <span className="text-slate-200">{new Date().toISOString()}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Policy Action</span>
            <span className={isRed ? "text-rose-400" : "text-amber-400"}>DENY & LOG</span>
          </div>
        </div>

        {copy.showRegister ? (
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <Link
              href="/register-device"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm px-4 py-2.5 transition-colors"
            >
              Register This Office Device
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm px-4 py-2.5 transition-colors"
            >
              Admin Sign-In
            </Link>
          </div>
        ) : (
          <div className="mt-6 flex items-center justify-between text-xs text-slate-500">
            <span>Every denied request is committed to the append-only SHA-256 audit log.</span>
            <Link href="/intake" className="text-slate-300 underline underline-offset-2 hover:text-white">
              Student Enquiry?
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
