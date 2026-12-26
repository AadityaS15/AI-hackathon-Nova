import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import { SESSION_COOKIE_NAME } from "@/lib/security-gate";
import { getAuthContext, shouldUseSecureCookie } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const ipAddress = extractClientIp(request.headers);
  const ctx = await getAuthContext();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await prisma.session
      .deleteMany({ where: { tokenHash: sha256Hex(token) } })
      .catch(() => {});
  }

  if (ctx) {
    await appendAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      deviceId: ctx.device?.id ?? null,
      deviceLabel: ctx.device?.label ?? null,
      ipAddress,
      action: "LOGOUT",
      entityType: "Session",
      entityId: ctx.sessionId,
    }).catch(() => {});
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: shouldUseSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
