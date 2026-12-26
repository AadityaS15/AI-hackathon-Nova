import { NextResponse } from "next/server";
import { cookies } from "next/headers";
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
import { signInternalGatePayload, verifyInternalGatePayload } from "@/lib/edge-crypto";
import { pickCounsellorForLead } from "@/lib/allocation";
import { appendAuditLog } from "@/lib/audit";
import { shouldUseSecureCookie } from "@/lib/auth";

const CHAT_COOKIE_NAME = "educrm_chat_sid";

const chatSchema = z.object({
  message: z.string().min(1).max(500),
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  email: z.string().email().optional(),
  programInterest: z.string().max(120).optional(),
  city: z.string().max(80).optional(),
});

async function readSignedChatStudentId(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(CHAT_COOKIE_NAME)?.value;
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const studentId = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const ok = await verifyInternalGatePayload(`chat|${studentId}`, sig);
  return ok ? studentId : null;
}

export async function GET() {
  const studentId = await readSignedChatStudentId();
  if (!studentId) {
    return NextResponse.json({ identified: false, messages: [] });
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      studentCode: true,
      fullName: true,
      programInterest: true,
      interactions: {
        where: { channel: "WEB_CHAT" },
        orderBy: { createdAt: "asc" },
        take: 40,
        select: {
          id: true,
          direction: true,
          body: true,
          createdAt: true,
        },
      },
    },
  });

  if (!student) {
    return NextResponse.json({ identified: false, messages: [] });
  }

  return NextResponse.json({
    identified: true,
    referenceCode: student.studentCode,
    firstName: student.fullName.split(" ")[0],
    programInterest: student.programInterest,
    messages: student.interactions,
  });
}

export async function POST(request: Request) {
  const ipAddress = extractClientIp(request.headers);

  // DB-backed per-IP rate limit (10 messages/minute)
  const recentCount = await prisma.auditLog.count({
    where: {
      ipAddress,
      action: { in: ["WEB_CHAT_INBOUND", "WEB_CHAT_LEAD_CREATED"] },
      createdAt: { gte: new Date(Date.now() - 60_000) },
    },
  });
  if (recentCount >= 10) {
    return NextResponse.json(
      { error: "Too many messages from this IP. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const parsed = chatSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a message (and valid name, email, and phone to start chatting)." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  let studentId = await readSignedChatStudentId();
  let studentCode = "";
  let matchedExisting = false;
  let issueSessionCookie = false;

  if (!studentId) {
    if (!data.fullName || !data.phone || !data.email) {
      return NextResponse.json(
        { error: "Please share your name, email, and mobile number to start the chat." },
        { status: 400 }
      );
    }

    const phoneHash = blindIndexPhone(data.phone);
    const emailHash = blindIndexEmail(data.email);

    const existing = await prisma.student.findFirst({
      where: { OR: [{ phoneHash }, { emailHash }] },
      select: { id: true, studentCode: true },
    });

    if (existing) {
      // Security: never issue a session cookie or disclose student details/history
      // when matching an existing student from an unauthenticated chat submission.
      studentId = existing.id;
      studentCode = existing.studentCode;
      matchedExisting = true;
      issueSessionCookie = false;
    } else {
      const program = data.programInterest?.trim() || "B.Tech Computer Science & AI";
      const assignedToId = await pickCounsellorForLead(program);
      const count = await prisma.student.count();
      studentCode = `EDU-2026-${String(count + 1).padStart(4, "0")}`;

      const created = await prisma.student.create({
        data: {
          studentCode,
          fullName: data.fullName.trim(),
          city: data.city?.trim() || "Bengaluru",
          state: "India",
          programInterest: program,
          leadSource: "Web Chat Widget",
          stage: "NEW",
          priority: "HIGH",
          leadScore: 76,
          phoneEncrypted: encryptPII(data.phone.trim()),
          emailEncrypted: encryptPII(data.email.trim().toLowerCase()),
          phoneMasked: maskPhone(data.phone),
          emailMasked: maskEmail(data.email),
          phoneHash,
          emailHash,
          consentStatus: "GRANTED",
          consentCapturedAt: new Date(),
          consentChannel: "Public Web Chat",
          retentionExpiresAt: new Date(Date.now() + 730 * 24 * 3_600_000),
          slaDueAt: new Date(Date.now() + 2 * 3_600_000),
          assignedToId,
        },
        select: { id: true, studentCode: true },
      });
      studentId = created.id;
      studentCode = created.studentCode;
      issueSessionCookie = true;
    }
  } else {
    const s = await prisma.student.findUnique({
      where: { id: studentId },
      select: { studentCode: true },
    });
    if (!s) {
      return NextResponse.json({ error: "Chat session expired. Refresh to restart." }, { status: 404 });
    }
    studentCode = s.studentCode;
    matchedExisting = true;
    issueSessionCookie = true;
  }

  const safeBody = scrubPII(data.message.trim());
  const inbound = await prisma.interaction.create({
    data: {
      studentId,
      channel: "WEB_CHAT",
      direction: "INBOUND",
      summary: matchedExisting ? "Visitor web chat message" : "New lead via public web chat",
      body: safeBody,
      status: "DELIVERED",
      providerRef: `chat-${Date.now().toString(36)}`,
    },
    select: { id: true, direction: true, body: true, createdAt: true },
  });

  await prisma.student.update({
    where: { id: studentId },
    data: { updatedAt: new Date() },
  });

  await appendAuditLog({
    actorEmail: "public-web-chat",
    actorRole: "WEB_CHAT",
    ipAddress,
    action: matchedExisting ? "WEB_CHAT_INBOUND" : "WEB_CHAT_LEAD_CREATED",
    entityType: "Interaction",
    entityId: inbound.id,
    metadata: {
      studentCode,
      matchedExisting,
      encryptedAtRest: "AES-256-GCM",
    },
  });

  // Return a uniform response when matching an existing student without a verified cookie
  // so unauthenticated callers cannot enumerate phones/emails or read history.
  const response = NextResponse.json(
    issueSessionCookie
      ? {
          ok: true,
          referenceCode: studentCode,
          message: inbound,
          ack: "Message delivered to our admissions team. An assigned counsellor will respond shortly.",
        }
      : {
          ok: true,
          referenceCode: null,
          message: null,
          ack: "Thank you — your message has been received by our admissions team.",
        },
    { status: 201 }
  );

  if (issueSessionCookie) {
    const sig = await signInternalGatePayload(`chat|${studentId}`);
    response.cookies.set({
      name: CHAT_COOKIE_NAME,
      value: `${studentId}.${sig}`,
      httpOnly: true,
      secure: shouldUseSecureCookie(),
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
  }
  return response;
}
