/**
 * Auditoría de operaciones importantes. La tabla AuditLog es de solo inserción
 * (trigger en BD). Nunca se registran contraseñas, tokens ni hashes.
 */
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import type { AuthContext } from "@/server/authz";

const SENSITIVE_KEYS = /^(passwordHash|password|token|sessionId|secret|curp|nss|rfc)$/i;

export function sanitize(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (depth > 5) return "[…]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "object" && value !== null && "toFixed" in value && "isZero" in value) return value.toString(); // Decimal
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1)) as Prisma.InputJsonValue;
  if (typeof value === "object") {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.test(k) ? (v ? "[PROTEGIDO]" : null) : sanitize(v, depth + 1);
    }
    return out as Prisma.InputJsonValue;
  }
  return value as Prisma.InputJsonValue;
}

/** Devuelve solo los campos que cambiaron entre dos objetos (para before/after compactos). */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key === "updatedAt" || key === "createdAt") continue;
    const bv = JSON.stringify(sanitize(before[key]));
    const av = JSON.stringify(sanitize(after[key]));
    if (bv !== av && key in after) {
      b[key] = before[key];
      a[key] = after[key];
    }
  }
  return { before: b, after: a };
}

export interface AuditEntry {
  action: string; // CREATE | UPDATE | ARCHIVE | RESTORE | APPROVE | REJECT | REVERSE | LOGIN ...
  entityType: string;
  entityId?: string | null;
  branchId?: string | null;
  before?: unknown;
  after?: unknown;
  context?: string;
}

export async function audit(ctx: AuthContext | null, entry: AuditEntry, tx: Tx = db) {
  await tx.auditLog.create({
    data: {
      organizationId: ctx?.orgId ?? null,
      userId: ctx?.user.id ?? null,
      userName: ctx?.user.name ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      branchId: entry.branchId ?? null,
      before: sanitize(entry.before) ?? undefined,
      after: sanitize(entry.after) ?? undefined,
      context: entry.context?.slice(0, 500),
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent?.slice(0, 300) ?? null,
    },
  });
}
