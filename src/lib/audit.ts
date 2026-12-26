import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { sha256Hex } from "./crypto";

export const GENESIS_HASH = "0".repeat(64);
const AUDIT_ADVISORY_LOCK_KEY = 73219026; // Stable int lock to serialize chain appends

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  deviceId?: string | null;
  deviceLabel?: string | null;
  ipAddress: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

export function computeAuditRowHash(row: {
  createdAtIso: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  deviceId: string | null;
  ipAddress: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  prevHash: string;
}): string {
  const canonical = stableStringify({
    createdAtIso: row.createdAtIso,
    actorId: row.actorId,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole,
    deviceId: row.deviceId,
    ipAddress: row.ipAddress,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: row.metadata ?? null,
    prevHash: row.prevHash,
  });
  return sha256Hex(canonical);
}

/**
 * Appends a tamper-evident row to AuditLog inside a serialized Postgres transaction.
 * Each row commits to the SHA-256 hash of the previous row (`prevHash`).
 */
export async function appendAuditLog(input: AuditEntryInput) {
  const createdAt = new Date();
  const actorId = input.actorId ?? null;
  const actorEmail = input.actorEmail ?? "anonymous";
  const actorRole = input.actorRole ?? "ANONYMOUS";
  const deviceId = input.deviceId ?? null;
  const deviceLabel = input.deviceLabel ?? null;
  const entityId = input.entityId ?? null;
  const metadata = input.metadata ?? null;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_ADVISORY_LOCK_KEY})`;

    const prev = await tx.auditLog.findFirst({
      orderBy: { seq: "desc" },
      select: { rowHash: true },
    });

    const prevHash = prev?.rowHash ?? GENESIS_HASH;
    const rowHash = computeAuditRowHash({
      createdAtIso: createdAt.toISOString(),
      actorId,
      actorEmail,
      actorRole,
      deviceId,
      ipAddress: input.ipAddress,
      action: input.action,
      entityType: input.entityType,
      entityId,
      metadata,
      prevHash,
    });

    return tx.auditLog.create({
      data: {
        createdAt,
        actorId,
        actorEmail,
        actorRole,
        deviceId,
        deviceLabel,
        ipAddress: input.ipAddress,
        action: input.action,
        entityType: input.entityType,
        entityId,
        metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        prevHash,
        rowHash,
      },
    });
  });
}

export interface ChainVerificationResult {
  valid: boolean;
  totalChecked: number;
  headHash: string;
  genesisHash: string;
  brokenAtSeq: number | null;
  brokenReason: string | null;
  checkedAt: string;
}

export interface AuditableRow {
  seq: number;
  createdAt: Date;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  deviceId: string | null;
  ipAddress: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  prevHash: string;
  rowHash: string;
}

/**
 * Verifies any ordered list of audit rows (used by live verifier AND in-memory tamper simulation).
 */
export function verifyAuditChainRows(rows: AuditableRow[]): ChainVerificationResult {
  let expectedPrev = GENESIS_HASH;
  let lastHash = GENESIS_HASH;

  for (const row of rows) {
    if (row.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalChecked: rows.length,
        headHash: lastHash,
        genesisHash: GENESIS_HASH,
        brokenAtSeq: row.seq,
        brokenReason: `Chain link mismatch at seq #${row.seq}: expected prevHash ${expectedPrev.slice(0, 12)}…, got ${row.prevHash.slice(0, 12)}….`,
        checkedAt: new Date().toISOString(),
      };
    }

    const recomputed = computeAuditRowHash({
      createdAtIso: row.createdAt.toISOString(),
      actorId: row.actorId,
      actorEmail: row.actorEmail,
      actorRole: row.actorRole,
      deviceId: row.deviceId,
      ipAddress: row.ipAddress,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      metadata: row.metadata,
      prevHash: row.prevHash,
    });

    if (recomputed !== row.rowHash) {
      return {
        valid: false,
        totalChecked: rows.length,
        headHash: lastHash,
        genesisHash: GENESIS_HASH,
        brokenAtSeq: row.seq,
        brokenReason: `Row payload hash mismatch at seq #${row.seq}: stored digest does not match recomputed SHA-256.`,
        checkedAt: new Date().toISOString(),
      };
    }

    expectedPrev = row.rowHash;
    lastHash = row.rowHash;
  }

  return {
    valid: true,
    totalChecked: rows.length,
    headHash: lastHash,
    genesisHash: GENESIS_HASH,
    brokenAtSeq: null,
    brokenReason: null,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Walks the entire AuditLog hash chain in sequence order and verifies
 * both `prevHash` linkage and every row's SHA-256 commitment.
 */
export async function verifyAuditChain(): Promise<ChainVerificationResult> {
  const rows = await prisma.auditLog.findMany({
    orderBy: { seq: "asc" },
  });
  return verifyAuditChainRows(rows);
}
