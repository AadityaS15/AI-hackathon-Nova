import { NextResponse, type NextRequest } from "next/server";
import { extractClientIp } from "@/lib/ip";
import { signInternalGatePayload } from "@/lib/edge-crypto";
import { DEMO_SIM_COOKIE_NAME, isDemoMode, resolveDemoGateInputs } from "@/lib/demo-mode";

const DEVICE_COOKIE_NAME = "educrm_device";
const SESSION_COOKIE_NAME = "educrm_session";

// Paths always reachable regardless of office IP or device (health, blocked screen, internal gate, public intake & web chat)
const ALWAYS_PUBLIC_PREFIXES = [
  "/_next/",
  "/favicon.ico",
  "/blocked",
  "/api/health",
  "/api/internal/gate",
  "/api/leads/intake",
  "/intake",
  "/chat",
  "/api/chat",
];

// Paths reachable publicly only when DEMO_MODE === "true"
const DEMO_PUBLIC_PREFIXES = [
  "/security-lab",
  "/api/security-lab",
];

// Paths reachable from INSIDE the office IP allowlist even before a device is approved
// (so a new workstation can register itself, and an admin can sign in to approve the first device).
const OFFICE_IP_ONLY_PREFIXES = [
  "/register-device",
  "/api/devices/register",
  "/api/devices/claim",
  "/api/devices/status",
  "/login",
  "/api/auth/",
  "/admin/devices",
  "/admin/security",
  "/api/admin/devices",
  "/api/admin/ips",
];

function startsWithAny(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p));
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (startsWithAny(pathname, ALWAYS_PUBLIC_PREFIXES)) {
    return NextResponse.next();
  }

  if (isDemoMode() && startsWithAny(pathname, DEMO_PUBLIC_PREFIXES)) {
    return NextResponse.next();
  }

  // Explicitly block any legacy or guessed export/download endpoint immediately
  const lower = pathname.toLowerCase();
  if (
    lower.includes("/export") ||
    lower.includes("/download-leads") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".xlsx")
  ) {
    const ipAddress = extractClientIp(request.headers);
    try {
      const gateUrl = new URL("/api/internal/gate", request.url);
      const payload = `${ipAddress}|${pathname}|${request.method}|EXPORT_ATTEMPT`;
      const sig = await signInternalGatePayload(payload);
      await fetch(gateUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "x-educrm-internal-sig": sig },
        body: JSON.stringify({
          ipAddress,
          path: pathname,
          method: request.method,
          userAgent: request.headers.get("user-agent") ?? "",
          forceReason: "EXPORT_ATTEMPT",
        }),
        cache: "no-store",
      });
    } catch {
      // Fall through to hard 403 block
    }
    return NextResponse.json(
      { error: "Bulk data export is permanently disabled in EduCRM (Zero-Egress Policy)." },
      { status: 403 }
    );
  }

  let ipAddress = extractClientIp(request.headers);
  let deviceToken = request.cookies.get(DEVICE_COOKIE_NAME)?.value ?? "";
  if (isDemoMode()) {
    // In DEMO_MODE, derive network & device inputs from signed simulation cookie
    // and feed them through the exact same /api/internal/gate code path.
    const sim = await resolveDemoGateInputs(request.cookies.get(DEMO_SIM_COOKIE_NAME)?.value);
    ipAddress = sim.ipAddress;
    deviceToken = sim.deviceToken;
  }
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
  const officeOnlyAllowed = startsWithAny(pathname, OFFICE_IP_ONLY_PREFIXES);
  const isApi = pathname.startsWith("/api/");

  try {
    const gateUrl = new URL("/api/internal/gate", request.url);
    const payload = `${ipAddress}|${pathname}|${request.method}`;
    const sig = await signInternalGatePayload(payload);

    const res = await fetch(gateUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-educrm-internal-sig": sig,
      },
      body: JSON.stringify({
        ipAddress,
        path: pathname,
        method: request.method,
        userAgent: request.headers.get("user-agent") ?? "",
        deviceToken,
        sessionToken,
        officeOnlyAllowed,
        isApi,
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      // Fail closed if the gate check cannot verify policy
      return denyResponse(request, isApi, "GATE_UNAVAILABLE", ipAddress, null);
    }

    const decision = (await res.json()) as {
      allow: boolean;
      reason?: string;
      logId?: string | null;
      ipAllowed: boolean;
      deviceApproved: boolean;
      deviceCode?: string | null;
      matchedRule?: string | null;
    };

    if (!decision.allow) {
      return denyResponse(
        request,
        isApi,
        decision.reason ?? "ACCESS_DENIED",
        ipAddress,
        decision.logId ?? null
      );
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-educrm-ip", ipAddress);
    requestHeaders.set("x-educrm-device-approved", decision.deviceApproved ? "1" : "0");
    if (decision.deviceCode) requestHeaders.set("x-educrm-device-code", decision.deviceCode);
    if (decision.matchedRule) requestHeaders.set("x-educrm-ip-rule", decision.matchedRule);

    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    // Strictly fail closed! Never allow access when gate verification fails.
    return denyResponse(request, isApi, "GATE_UNAVAILABLE", ipAddress, null);
  }
}

function denyResponse(
  request: NextRequest,
  isApi: boolean,
  reason: string,
  ipAddress: string,
  logId: string | null
) {
  if (isApi) {
    return NextResponse.json(
      {
        error:
          reason === "IP_NOT_ALLOWED"
            ? "Blocked: your IP address is outside the approved office network."
            : "Blocked: this browser does not hold an admin-approved office device token.",
        reason,
        ipAddress,
        ref: logId,
      },
      { status: 403 }
    );
  }

  const url = new URL("/blocked", request.url);
  url.searchParams.set("reason", reason);
  if (logId) url.searchParams.set("ref", logId);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
