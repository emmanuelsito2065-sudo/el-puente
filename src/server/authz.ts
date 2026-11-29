/**
 * Autorización en servidor: permiso (módulo:acción) × ámbito (sucursal u organización).
 *
 * Modelo:
 *   UserRole(branchId = null)  => los permisos del rol aplican a TODA la organización ("*").
 *   UserRole(branchId = X)     => los permisos del rol aplican solo a la sucursal X.
 *
 * Reglas de acceso a un registro:
 *   - registro de sucursal X     : requiere el permiso con ámbito "*" o X.
 *   - registro corporativo (null): requiere ámbito "*", salvo que el módulo marque el
 *     contenido corporativo como "heredable/visible" (p. ej. procedimientos, identidad),
 *     en cuyo caso basta con tener el permiso en cualquier ámbito.
 *
 * Todas las consultas de listados deben usar branchScope() para no filtrar datos ajenos.
 */
import { db } from "@/server/db";
import { ForbiddenError } from "@/server/errors";

export const ORG = "*";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  organizationId: string;
  employeeId: string | null;
  mustChangePassword: boolean;
}

export interface AuthContext {
  user: AuthUser;
  orgId: string;
  /** permiso -> conjunto de sucursales ("*" = toda la organización) */
  grants: Map<string, Set<string>>;
  roleKeys: string[];
  /** sucursal elegida en el selector; null = vista consolidada */
  activeBranchId: string | null;
  sessionId?: string;
  ip?: string | null;
  userAgent?: string | null;
}

export async function loadGrants(userId: string) {
  const roles = await db.userRole.findMany({
    where: { userId },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  const grants = new Map<string, Set<string>>();
  const roleKeys = new Set<string>();
  for (const ur of roles) {
    roleKeys.add(ur.role.key);
    const scope = ur.branchId ?? ORG;
    for (const rp of ur.role.permissions) {
      const key = rp.permission.key;
      if (!grants.has(key)) grants.set(key, new Set());
      grants.get(key)!.add(scope);
    }
  }
  return { grants, roleKeys: [...roleKeys] };
}

/**
 * ¿Puede el usuario ejecutar `perm`?
 *   branchId === undefined -> en algún ámbito
 *   branchId === null      -> a nivel organización (registros corporativos)
 *   branchId === "abc"     -> en la sucursal abc
 */
export function can(ctx: Pick<AuthContext, "grants">, perm: string, branchId?: string | null): boolean {
  const scopes = ctx.grants.get(perm);
  if (!scopes || scopes.size === 0) return false;
  if (branchId === undefined) return true;
  if (scopes.has(ORG)) return true;
  if (branchId === null) return false;
  return scopes.has(branchId);
}

export function canAny(ctx: Pick<AuthContext, "grants">, perms: string[], branchId?: string | null) {
  return perms.some((p) => can(ctx, p, branchId));
}

export function authorize(ctx: AuthContext, perm: string, branchId?: string | null, message?: string): void {
  if (!can(ctx, perm, branchId)) throw new ForbiddenError(message);
}

/** Lectura de un registro con soporte a contenido corporativo visible para sucursales. */
export function canRead(ctx: AuthContext, perm: string, recordBranchId: string | null, corporateVisible = false): boolean {
  if (recordBranchId === null && corporateVisible) return can(ctx, perm);
  return can(ctx, perm, recordBranchId);
}

export function requireRead(ctx: AuthContext, perm: string, recordBranchId: string | null, corporateVisible = false) {
  if (!canRead(ctx, perm, recordBranchId, corporateVisible)) throw new ForbiddenError("No tiene acceso a este registro.");
}

/** Sucursales en las que el usuario tiene el permiso; "*" si es organizacional. */
export function scopesFor(ctx: Pick<AuthContext, "grants">, perm: string): typeof ORG | string[] {
  const s = ctx.grants.get(perm);
  if (!s) return [];
  if (s.has(ORG)) return ORG;
  return [...s];
}

export interface ScopeOptions {
  /** incluir registros corporativos (branchId null) para usuarios con ámbito de sucursal */
  corporateVisible?: boolean;
  /** campo de sucursal en el modelo (por defecto "branchId") */
  field?: string;
  /** ignorar el selector de sucursal activa */
  ignoreActiveBranch?: boolean;
}

/**
 * Filtro Prisma por sucursal para listados. Combina:
 *   1) las sucursales autorizadas para el permiso, y
 *   2) la sucursal elegida en el selector (si existe).
 * Devuelve un objeto `where` parcial. Si el usuario no tiene el permiso, el filtro no devuelve nada.
 */
export function branchScope(ctx: AuthContext, perm: string, opts: ScopeOptions = {}): Record<string, unknown> {
  const field = opts.field ?? "branchId";
  const scopes = scopesFor(ctx, perm);
  const active = opts.ignoreActiveBranch ? null : ctx.activeBranchId;
  const nothing = { [field]: "__none__" };

  if (scopes !== ORG && scopes.length === 0) return nothing;

  if (active) {
    const allowed = scopes === ORG || scopes.includes(active);
    if (!allowed) return nothing;
    return opts.corporateVisible ? { OR: [{ [field]: active }, { [field]: null }] } : { [field]: active };
  }

  if (scopes === ORG) return {};
  return opts.corporateVisible ? { OR: [{ [field]: { in: scopes } }, { [field]: null }] } : { [field]: { in: scopes } };
}

/** ¿Puede el usuario crear registros corporativos (branchId null) o en la sucursal indicada? */
export function assertWriteScope(ctx: AuthContext, perm: string, branchId: string | null) {
  if (!can(ctx, perm, branchId)) {
    throw new ForbiddenError(branchId === null ? "Solo usuarios con ámbito corporativo pueden registrar información para toda la organización." : "No tiene permiso en la sucursal seleccionada.");
  }
}

/** Sucursales que el usuario puede ver en el selector. */
export async function accessibleBranches(ctx: AuthContext) {
  const all = await db.branch.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: { id: true, name: true, code: true, status: true, timezone: true },
  });
  const anyOrg = [...ctx.grants.values()].some((s) => s.has(ORG));
  if (anyOrg) return all;
  const ids = new Set<string>();
  for (const s of ctx.grants.values()) s.forEach((b) => ids.add(b));
  return all.filter((b) => ids.has(b.id));
}

export function hasOrgScope(ctx: AuthContext): boolean {
  return [...ctx.grants.values()].some((s) => s.has(ORG));
}
