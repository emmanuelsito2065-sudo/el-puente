/** Catálogos para formularios y filtros (respetan el ámbito del usuario). */
import { db } from "@/server/db";
import { type AuthContext, can, scopesFor, ORG } from "@/server/authz";
import { fullName } from "@/lib/utils";

export interface Opt {
  value: string;
  label: string;
  /** Sucursal dueña (null = corporativo). Los formularios filtran por la sucursal elegida. */
  scope?: string | null;
}

/** Sucursales donde el usuario tiene `perm`; incluye "Corporativo" si tiene ámbito organizacional. */
export async function branchOptions(ctx: AuthContext, perm: string, opts: { includeCorporate?: boolean } = {}): Promise<Opt[]> {
  const scopes = scopesFor(ctx, perm);
  const branches = await db.branch.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null, ...(scopes === ORG ? {} : { id: { in: scopes } }) },
    orderBy: { name: "asc" },
  });
  const list = branches.map((b) => ({ value: b.id, label: `${b.name.replace("Dulcería y Abarrotes El Puente — ", "")}${b.status === "SUSPENDED" ? " (suspendida)" : ""}` }));
  if (opts.includeCorporate && can(ctx, perm, null)) list.unshift({ value: "CORPORATE", label: "Corporativo (toda la organización)" });
  return list;
}

/** Sucursal por defecto para formularios: la activa, o "CORPORATE" si es vista consolidada. */
export function defaultBranchValue(ctx: AuthContext, perm: string, corporateAllowed = true) {
  if (ctx.activeBranchId) return ctx.activeBranchId;
  if (corporateAllowed && can(ctx, perm, null)) return "CORPORATE";
  return "";
}

export function parseBranchField(v: string | null | undefined): string | null {
  return !v || v === "CORPORATE" ? null : v;
}

export async function branchNameMap(orgId: string) {
  const b = await db.branch.findMany({ where: { organizationId: orgId }, select: { id: true, name: true } });
  return new Map(b.map((x) => [x.id, x.name.replace("Dulcería y Abarrotes El Puente — ", "")]));
}

export function branchLabel(map: Map<string, string>, id: string | null | undefined) {
  return id ? map.get(id) ?? "—" : "Corporativo";
}

export async function userOptions(ctx: AuthContext): Promise<Opt[]> {
  const users = await db.user.findMany({ where: { organizationId: ctx.orgId, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return users.map((u) => ({ value: u.id, label: u.name }));
}

export async function userNameMap(orgId: string) {
  const u = await db.user.findMany({ where: { organizationId: orgId }, select: { id: true, name: true } });
  return new Map(u.map((x) => [x.id, x.name]));
}

export async function employeeOptions(ctx: AuthContext, perm = "hr:view", branchId?: string | null): Promise<Opt[]> {
  const scopes = scopesFor(ctx, perm);
  const where = {
    organizationId: ctx.orgId,
    status: { not: "TERMINATED" as const },
    ...(branchId ? { branchId } : scopes === ORG ? {} : { branchId: { in: scopes } }),
  };
  const emps = await db.employee.findMany({ where, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], select: { id: true, firstName: true, lastName: true, secondLastName: true, employeeNumber: true, branchId: true } });
  return emps.map((e) => ({ value: e.id, label: `${fullName(e)} (${e.employeeNumber})`, scope: e.branchId }));
}

export async function departmentOptions(orgId: string): Promise<Opt[]> {
  const d = await db.department.findMany({ where: { organizationId: orgId, archivedAt: null }, orderBy: { name: "asc" } });
  return d.map((x) => ({ value: x.id, label: x.name, scope: x.branchId }));
}

export async function positionOptions(orgId: string): Promise<Opt[]> {
  const p = await db.position.findMany({ where: { organizationId: orgId, archivedAt: null }, orderBy: { title: "asc" }, include: { department: true } });
  return p.map((x) => ({ value: x.id, label: x.department ? `${x.title} — ${x.department.name}` : x.title, scope: x.branchId }));
}

export async function supplierOptions(orgId: string): Promise<Opt[]> {
  const s = await db.supplier.findMany({ where: { organizationId: orgId, archivedAt: null, isActive: true }, orderBy: { name: "asc" } });
  return s.map((x) => ({ value: x.id, label: x.name }));
}
