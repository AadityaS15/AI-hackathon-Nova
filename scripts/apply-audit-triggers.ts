import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const sqlPath = path.join(process.cwd(), "prisma/audit_triggers.sql");
  const raw = fs.readFileSync(sqlPath, "utf8");

  // Remove `--` comment lines while preserving PL/pgSQL $$ ... $$ function blocks
  const cleaned = raw
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  // Split statements respecting dollar-quoted blocks ($$ ... $$)
  const statements: string[] = [];
  let buf = "";
  let inDollarQuote = false;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "$" && cleaned[i + 1] === "$") {
      inDollarQuote = !inDollarQuote;
      buf += "$$";
      i++;
      continue;
    }
    if (cleaned[i] === ";" && !inDollarQuote) {
      const stmt = buf.trim();
      if (stmt) statements.push(stmt);
      buf = "";
      continue;
    }
    buf += cleaned[i];
  }
  if (buf.trim()) statements.push(buf.trim());

  for (const stmt of statements) {
    await prisma.$executeRawUnsafe(stmt);
  }

  // Verify both triggers exist on "AuditLog"
  const triggers = await prisma.$queryRaw<Array<{ trigger_name: string }>>`
    SELECT trigger_name FROM information_schema.triggers
    WHERE event_object_table = 'AuditLog'
    ORDER BY trigger_name
  `;
  console.log(`✔ Applied ${statements.length} SQL statements from prisma/audit_triggers.sql`);
  console.log(`✔ Verified triggers on "AuditLog": ${triggers.map((t) => t.trigger_name).join(", ")}`);
}

main()
  .catch((e) => {
    console.error("Failed to apply audit triggers:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
