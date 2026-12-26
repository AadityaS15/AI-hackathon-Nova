import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import { appendAuditLog } from "@/lib/audit";

const dlpSchema = z.object({
  event: z.enum(["COPY_BLOCKED", "CUT_BLOCKED", "PRINT_BLOCKED", "CONTEXT_MENU_BLOCKED", "SCREENSHOT_SHORTCUT"]),
  path: z.string().max(200),
  studentCode: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;

  const parsed = dlpSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "DLP_ATTEMPT",
    entityType: "Security",
    entityId: parsed.data.studentCode ?? null,
    metadata: {
      event: parsed.data.event,
      path: parsed.data.path,
    },
  });

  return NextResponse.json({ ok: true });
}
