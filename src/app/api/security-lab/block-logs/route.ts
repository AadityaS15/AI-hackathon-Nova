import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo-mode";

export async function GET() {
  if (!isDemoMode()) {
    return NextResponse.json({ error: "Security Lab is only enabled when DEMO_MODE=true." }, { status: 404 });
  }

  const [blocked, audit] = await Promise.all([
    prisma.blockedAttemptLog.findFirst({
      where: { reason: "EXPORT_ATTEMPT" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.findFirst({
      where: { action: "BLOCKED_DEVICE" },
      orderBy: { seq: "desc" },
    }),
  ]);

  return NextResponse.json({ blocked, audit });
}
