import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { clampPage, clampPageSize } from "@/lib/utils";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "ADMIN", allowAdminWithoutDevice: true });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = clampPage(url.searchParams.get("page"));
  const pageSize = clampPageSize(url.searchParams.get("pageSize"));
  const reason = (url.searchParams.get("reason") ?? "").trim();

  const where = reason ? { reason } : {};

  const [total, items] = await Promise.all([
    prisma.blockedAttemptLog.count({ where }),
    prisma.blockedAttemptLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}
