import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, hashToken, validateSessionToken } from "@/server/auth/session";
import { loadGrants, type AuthContext, can, ORG } from "@/server/authz";
import { UnauthenticatedError, ForbiddenError } from "@/server/errors";
import { db } from "@/server/db";

export const BRANCH_COOKIE = "ep_branch";

export async function requestMeta() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
  return { ip, userAgent: h.get("user-agent") };
}

/** Contexto de autenticación de la petición actual (memoizado por request). */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await validateSessionToken(token);
  if (!session) return null;
  const { grants, roleKeys } = await loadGrants(session.userId);
  const meta = await requestMeta();

  // Sucursal activa: solo si el usuario tiene algún permiso en ella y la sucursal existe
  let activeBranchId: string | null = null;
  const wanted = jar.get(BRANCH_COOKIE)?.value;
  if (wanted && wanted !== "all") {
    const hasAccess = [...grants.values()].some((s) => s.has(ORG) || s.has(wanted));
    if (hasAccess) {
      const exists = await db.branch.findFirst({ where: { id: wanted, organizationId: session.user.organizationId }, select: { id: true } });
      if (exists) activeBranchId = wanted;
    }
  }
  // Usuarios con una sola sucursal (sin ámbito organizacional) quedan fijos en ella
  if (!activeBranchId) {
    const scopes = new Set<string>();
    grants.forEach((s) => s.forEach((b) => scopes.add(b)));
    if (!scopes.has(ORG) && scopes.size === 1) activeBranchId = [...scopes][0]!;
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      organizationId: session.user.organizationId,
      employeeId: session.user.employeeId,
      mustChangePassword: session.user.mustChangePassword,
    },
    orgId: session.user.organizationId,
    grants,
    roleKeys,
    activeBranchId,
    sessionId: hashToken(token),
    ip: meta.ip,
    userAgent: meta.userAgent,
  };
});

/** Para páginas: redirige a /login si no hay sesión. */
export async function requireUser(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Para páginas: exige un permiso (en cualquier ámbito) o muestra 403. */
export async function requirePage(perm: string | string[]): Promise<AuthContext> {
  const ctx = await requireUser();
  const perms = Array.isArray(perm) ? perm : [perm];
  if (!perms.some((p) => can(ctx, p))) redirect("/sin-acceso");
  return ctx;
}

/** Para acciones de servidor: lanza error si no hay sesión. */
export async function requireActionContext(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new UnauthenticatedError();
  return ctx;
}

export function ensure(ctx: AuthContext, perm: string, branchId?: string | null) {
  if (!can(ctx, perm, branchId)) throw new ForbiddenError();
}
