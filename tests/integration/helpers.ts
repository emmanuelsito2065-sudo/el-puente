import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { loadGrants, type AuthContext } from "@/server/authz";
import { seed } from "../../prisma/seed";
import { setSetting } from "@/server/services/settings";

let seeded: Awaited<ReturnType<typeof seed>> | null = null;

export async function ensureSeed() {
  if (!seeded) seeded = await seed(db, { adminEmail: "admin@test.mx", adminPassword: "Admin-Test-2026x", quiet: true });
  const org = await db.organization.findFirstOrThrow();
  const branches = await db.branch.findMany({ where: { organizationId: org.id }, orderBy: { code: "asc" } });
  const juarez = branches.find((b) => b.code === "JUAREZ")!;
  const principal = branches.find((b) => b.code === "PRINCIPAL")!;
  return { org, juarez, principal };
}

export async function ctxFor(userId: string, activeBranchId: string | null = null): Promise<AuthContext> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const { grants, roleKeys } = await loadGrants(u.id);
  return {
    user: { id: u.id, name: u.name, email: u.email, organizationId: u.organizationId, employeeId: u.employeeId, mustChangePassword: false },
    orgId: u.organizationId, grants, roleKeys, activeBranchId, ip: "127.0.0.1", userAgent: "vitest",
  };
}

/** Crea un usuario con un rol del sistema en el ámbito indicado (null = organización). */
export async function makeUser(roleKey: string, branchId: string | null, extra: { employeeId?: string } = {}) {
  const org = await db.organization.findFirstOrThrow();
  const role = await db.role.findUniqueOrThrow({ where: { organizationId_key: { organizationId: org.id, key: roleKey } } });
  const u = await db.user.create({
    data: {
      organizationId: org.id, email: `${roleKey.toLowerCase()}-${randomBytes(4).toString("hex")}@test.mx`, name: `${roleKey} prueba`, passwordHash: "x", employeeId: extra.employeeId,
      roles: { create: { roleId: role.id, branchId, scopeKey: branchId ?? "ORG" } },
    },
  });
  return ctxFor(u.id);
}

export async function adminCtx() {
  const u = await db.user.findUniqueOrThrow({ where: { email: "admin@test.mx" } });
  return ctxFor(u.id);
}

export async function setThreshold(ctx: AuthContext, value: string, branchId: string | null = null) {
  await setSetting(ctx, { key: "finance.approvalThreshold", value, branchId });
}
