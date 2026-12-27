import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { encryptPII } from "@/lib/crypto";
import { appendAuditLog } from "@/lib/audit";
import { canAccessStudent } from "@/lib/scope";
import { isDemoMode } from "@/lib/demo-mode";

/**
 * DPDP Act 2027 Right to Erasure:
 * - Any authorised staff member may flag ERASURE_REQUESTED.
 * - ADMIN may confirm permanent crypto-shredding of encrypted contact details.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth(request);
  if (!auth.ok) return auth.response;
  const { ctx } = auth;
  const { id } = await params;

  if (isDemoMode()) {
    return NextResponse.json({ error: "disabled in public demo" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { confirmShred?: boolean };
  const student = await prisma.student.findUnique({
    where: { id },
    select: {
      id: true,
      studentCode: true,
      assignedToId: true,
      assignedTo: { select: { teamName: true } },
      consentStatus: true,
    },
  });

  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  if (body.confirmShred) {
    if (ctx.user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only an Administrator can execute DPDP crypto-shredding." },
        { status: 403 }
      );
    }

    const erased = await prisma.student.update({
      where: { id },
      data: {
        fullName: `Erased Data Principal (${student.studentCode})`,
        phoneEncrypted: encryptPII("ERASED"),
        emailEncrypted: encryptPII("erased@redacted.invalid"),
        phoneMasked: "[ERASED]",
        emailMasked: "[ERASED]",
        phoneHash: `erased-${student.id}`,
        emailHash: `erased-${student.id}`,
        notes: "Personal data erased under DPDP Act 2027 right-to-erasure workflow.",
        consentStatus: "ERASED",
        erasureRequestedAt: new Date(),
      },
      select: { id: true, studentCode: true, consentStatus: true },
    });

    await appendAuditLog({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      deviceId: ctx.device?.id ?? null,
      deviceLabel: ctx.device?.label ?? null,
      ipAddress: ctx.ipAddress,
      action: "DPDP_CRYPTO_SHRED",
      entityType: "Student",
      entityId: student.id,
      metadata: { studentCode: student.studentCode },
    });

    return NextResponse.json({ ok: true, student: erased });
  }

  if (!canAccessStudent(ctx, student)) {
    return NextResponse.json(
      { error: "Access denied: student is outside your authorized scope." },
      { status: 403 }
    );
  }

  const flagged = await prisma.student.update({
    where: { id },
    data: { consentStatus: "ERASURE_REQUESTED", erasureRequestedAt: new Date() },
    select: { id: true, studentCode: true, consentStatus: true },
  });

  await appendAuditLog({
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.user.role,
    deviceId: ctx.device?.id ?? null,
    deviceLabel: ctx.device?.label ?? null,
    ipAddress: ctx.ipAddress,
    action: "ERASURE_REQUEST",
    entityType: "Student",
    entityId: student.id,
    metadata: { studentCode: student.studentCode },
  });

  return NextResponse.json({ ok: true, student: flagged });
}
