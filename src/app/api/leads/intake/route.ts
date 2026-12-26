import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  blindIndexEmail,
  blindIndexPhone,
  encryptPII,
  maskEmail,
  maskPhone,
  scrubPII,
} from "@/lib/crypto";
import { extractClientIp } from "@/lib/ip";
import { pickCounsellorForLead } from "@/lib/allocation";
import { appendAuditLog } from "@/lib/audit";

const intakeSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(8).max(20),
  email: z.string().email(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  programInterest: z.string().min(2).max(120),
  campus: z.string().max(80).optional(),
  leadSource: z.string().max(80).optional(),
  utmCampaign: z.string().max(120).optional(),
  message: z.string().max(1000).optional(),
  consentGranted: z.boolean().refine((v) => v === true, {
    message: "Explicit DPDP Act consent is required.",
  }),
});

/**
 * Public Lead Intake Endpoint (zero data exposure — write-only!).
 * Encrypts phone & email with AES-256-GCM before storing, checks duplicates via
 * HMAC blind index, logs an initial WEB_CHAT/enquiry timeline event, and
 * auto-allocates to the best-fit counsellor.
 */
export async function POST(request: Request) {
  const ipAddress = extractClientIp(request.headers);

  // DB-backed per-IP rate limit (10 submissions/minute)
  const recentCount = await prisma.auditLog.count({
    where: {
      ipAddress,
      action: { in: ["LEAD_INTAKE", "LEAD_INTAKE_DUPLICATE"] },
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
  });
  if (recentCount >= 10) {
    return NextResponse.json(
      { error: "Too many enquiries from this IP. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let parsed;
  try {
    parsed = intakeSchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please complete all required fields." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const phoneHash = blindIndexPhone(data.phone);
  const emailHash = blindIndexEmail(data.email);

  const existing = await prisma.student.findFirst({
    where: { OR: [{ phoneHash }, { emailHash }] },
    select: { id: true, studentCode: true },
  });

  if (existing) {
    if (data.message) {
      await prisma.interaction.create({
        data: {
          studentId: existing.id,
          channel: "WEB_CHAT",
          direction: "INBOUND",
          summary: "Repeat enquiry captured via web intake",
          body: scrubPII(data.message),
          status: "DELIVERED",
          providerRef: `intake-${Date.now().toString(36)}`,
        },
      });
    }
    await appendAuditLog({
      actorEmail: "public-intake",
      actorRole: "WEBHOOK",
      ipAddress,
      action: "LEAD_INTAKE_DUPLICATE",
      entityType: "Student",
      entityId: existing.id,
      metadata: { studentCode: existing.studentCode, source: data.leadSource ?? "Website" },
    });
    // Uniform response so public intake cannot enumerate existing students or reference codes
    return NextResponse.json(
      {
        ok: true,
        message: "Thank you — your enquiry has been received. An admission counsellor will connect shortly.",
      },
      { status: 201 }
    );
  }

  const assignedToId = await pickCounsellorForLead(data.programInterest);
  const count = await prisma.student.count();
  const studentCode = `EDU-2026-${String(count + 1).padStart(4, "0")}`;

  const created = await prisma.student.create({
    data: {
      studentCode,
      fullName: data.fullName.trim(),
      city: data.city.trim(),
      state: data.state.trim(),
      programInterest: data.programInterest.trim(),
      campus: data.campus?.trim() || "Bengaluru",
      leadSource: data.leadSource?.trim() || "Website Form",
      utmCampaign: data.utmCampaign?.trim() || null,
      stage: "NEW",
      priority: "HIGH",
      leadScore: 72,
      phoneEncrypted: encryptPII(data.phone.trim()),
      emailEncrypted: encryptPII(data.email.trim().toLowerCase()),
      phoneMasked: maskPhone(data.phone),
      emailMasked: maskEmail(data.email),
      phoneHash,
      emailHash,
      consentStatus: "GRANTED",
      consentCapturedAt: new Date(),
      consentChannel: "Public DPDP Consent Form",
      retentionExpiresAt: new Date(Date.now() + 730 * 24 * 3_600_000),
      slaDueAt: new Date(Date.now() + 2 * 3_600_000),
      assignedToId,
      notes: data.message ? scrubPII(data.message) : "",
    },
    select: { id: true, studentCode: true },
  });

  await prisma.interaction.create({
    data: {
      studentId: created.id,
      channel: "WEB_CHAT",
      direction: "INBOUND",
      summary: `New enquiry from ${data.leadSource?.trim() || "Website Form"}`,
      body: data.message
        ? scrubPII(data.message)
        : `Interested in ${data.programInterest.trim()}. Explicit DPDP consent captured.`,
      status: "DELIVERED",
      maskedTarget: maskPhone(data.phone),
      providerRef: `intake-${Date.now().toString(36)}`,
    },
  });

  await appendAuditLog({
    actorEmail: "public-intake",
    actorRole: "WEBHOOK",
    ipAddress,
    action: "LEAD_INTAKE",
    entityType: "Student",
    entityId: created.id,
    metadata: {
      studentCode: created.studentCode,
      programInterest: data.programInterest,
      source: data.leadSource ?? "Website Form",
      autoAllocated: Boolean(assignedToId),
    },
  });

  return NextResponse.json(
    {
      ok: true,
      message: "Thank you — your enquiry has been received. An admission counsellor will connect shortly.",
    },
    { status: 201 }
  );
}
