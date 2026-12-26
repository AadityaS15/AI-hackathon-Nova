import "server-only";
import { prisma } from "./prisma";

/**
 * Smart Lead Allocation Engine:
 * Chooses an active counsellor using specialization match + lowest active workload
 * relative to dailyCapacity (fair capacity-weighted round-robin).
 */
export async function pickCounsellorForLead(programInterest: string): Promise<string | null> {
  const counsellors = await prisma.user.findMany({
    where: { role: "COUNSELLOR", active: true },
    select: {
      id: true,
      specialization: true,
      dailyCapacity: true,
      _count: {
        select: {
          assignedStudents: {
            where: { stage: { notIn: ["ENROLLED", "LOST"] } },
          },
        },
      },
    },
  });

  if (counsellors.length === 0) return null;

  const prog = programInterest.toLowerCase();
  const scored = counsellors.map((c) => {
    const spec = c.specialization.toLowerCase();
    const specBonus =
      (prog.includes("b.tech") || prog.includes("cs") || prog.includes("ai")) && spec.includes("tech")
        ? -5
        : prog.includes("mba") && spec.includes("manage")
          ? -5
          : (prog.includes("law") || prog.includes("bba")) && spec.includes("commerce")
            ? -5
            : 0;
    const loadRatio = c._count.assignedStudents / Math.max(1, c.dailyCapacity);
    return { id: c.id, score: loadRatio * 100 + specBonus };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored[0]?.id ?? null;
}
