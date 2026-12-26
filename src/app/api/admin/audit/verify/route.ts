import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog, verifyAuditChain } from "@/lib/audit";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const result = await verifyAuditChain();

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "AUDIT_VERIFY",
    entityType: "AuditLog",
    metadata: {
      valid: result.valid,
      totalChecked: result.totalChecked,
      brokenAtSeq: result.brokenAtSeq,
    },
  });

  return NextResponse.json(result);
}
