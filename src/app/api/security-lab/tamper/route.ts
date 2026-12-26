import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo-mode";
import { verifyAuditChainRows } from "@/lib/audit";

/**
 * Fetches the real AuditLog rows, verifies the real chain, then mutates an
 * IN-MEMORY COPY (never modifying PostgreSQL!) and re-runs the exact same
 * SHA-256 chain verifier to pinpoint the first broken row.
 */
export async function POST() {
  if (!isDemoMode()) {
    return NextResponse.json({ error: "Security Lab is only enabled when DEMO_MODE=true." }, { status: 404 });
  }

  const rows = await prisma.auditLog.findMany({
    orderBy: { seq: "asc" },
  });

  if (rows.length === 0) {
    return NextResponse.json({
      error: "No audit rows found yet. Run the seed script or perform an action first.",
    }, { status: 400 });
  }

  const original = verifyAuditChainRows(rows);

  // Pick a middle row (or row 0 if only 1 row) and mutate strictly in memory
  const targetIndex = rows.length >= 3 ? Math.floor(rows.length / 2) : 0;
  const tamperedRows = rows.map((row, idx) =>
    idx === targetIndex
      ? {
          ...row,
          action: `${row.action}_TAMPERED`,
          metadata: {
            ...(typeof row.metadata === "object" && row.metadata !== null ? row.metadata : {}),
            tamperedInMemory: true,
          },
        }
      : { ...row }
  );

  const tampered = verifyAuditChainRows(tamperedRows);
  const target = rows[targetIndex];

  return NextResponse.json({
    databaseUnmodified: true,
    original,
    tampered,
    mutatedRow: {
      seq: target.seq,
      originalAction: target.action,
      alteredAction: `${target.action}_TAMPERED`,
      storedRowHash: target.rowHash,
    },
  });
}
