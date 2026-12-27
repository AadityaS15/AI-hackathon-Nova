import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { counsellorScopeWhere } from "@/lib/scope";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { minRole: "TEAM_LEAD" });
  if (!auth.ok) return auth.response;

  const staff = await prisma.user.findMany({
    where: { active: true, role: "COUNSELLOR", ...counsellorScopeWhere(auth.ctx) },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      teamName: true,
      specialization: true,
      dailyCapacity: true,
      _count: {
        select: { assignedStudents: { where: { stage: { notIn: ["ENROLLED", "LOST"] } } } },
      },
    },
  });

  return NextResponse.json({ staff });
}
