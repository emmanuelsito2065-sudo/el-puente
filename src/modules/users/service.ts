/**
 * Usuarios, roles y permisos.
 * Prevención de escalamiento de privilegios:
 *  - Solo se puede asignar un rol si quien asigna posee TODOS los permisos de ese rol
 *    en el ámbito destino (organización o sucursal).
 *  - Solo se pueden incluir en un rol personalizado permisos que quien edita posee a nivel organización.
 *  - Los roles del sistema no se editan desde la interfaz (se sincronizan con el catálogo).
 *  - Nadie puede suspenderse ni quitarse sus propios roles.
 */
import type { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, authorize, can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { hashPassword } from "@/server/auth/password";
import { invalidateUserSessions } from "@/server/auth/session";
import { parseBranchField } from "@/server/services/lookups";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { slugify } from "@/lib/utils";
import type { createUserSchema, assignRoleSchema, roleSchema, userStatusSchema, linkEmployeeSchema } from "./schemas";

/** Contraseña temporal que cumple la política (mostrada una sola vez). */
export function temporaryPassword() {
  const core = randomBytes(9).toString("base64url").replace(/[-_]/g, "x");
  return `Tmp-${core}7a`;
}

async function assertCanGrantRole(ctx: AuthContext, roleId: string, branchId: string | null) {
  const role = await db.role.findFirst({ where: { id: roleId, organizationId: ctx.orgId }, include: { permissions: { include: { permission: true } } } });
  if (!role) throw new NotFoundError("Rol inexistente.");
  authorize(ctx, "users:manage", branchId);
  const missing = role.permissions.map((p) => p.permission.key).filter((k) => !can(ctx, k, branchId));
  if (missing.length) throw new ForbiddenError(`No puede asignar el rol «${role.name}»: incluye permisos que usted no tiene en ese ámbito (${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}).`);
  return role;
}

async function validateBranch(ctx: AuthContext, branchId: string | null) {
  if (!branchId) return;
  const b = await db.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId } });
  if (!b) throw new AppError("Sucursal inválida.");
}

export async function createUser(ctx: AuthContext, input: z.infer<typeof createUserSchema>) {
  const branchId = parseBranchField(input.branchId);
  authorize(ctx, "users:create", branchId);
  await validateBranch(ctx, branchId);
  await assertCanGrantRole(ctx, input.roleId, branchId);
  if (await db.user.findUnique({ where: { email: input.email } })) throw new AppError("Ya existe un usuario con ese correo.", 400, { email: ["Correo ya registrado"] });
  if (input.employeeId) {
    const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId }, include: { user: true } });
    if (!emp) throw new AppError("Empleado inválido.");
    if (emp.user) throw new AppError("Ese empleado ya tiene una cuenta vinculada.");
  }
  const tempPassword = temporaryPassword();
  const user = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        organizationId: ctx.orgId, name: input.name, email: input.email, employeeId: input.employeeId, passwordHash: await hashPassword(tempPassword), mustChangePassword: true,
        roles: { create: { roleId: input.roleId, branchId, scopeKey: branchId ?? "ORG" } },
      },
    });
    await audit(ctx, { action: "CREATE", entityType: "User", entityId: u.id, branchId, after: { name: u.name, email: u.email, roleId: input.roleId, branchId } }, tx);
    return u;
  });
  return { id: user.id, tempPassword };
}

export async function assignRole(ctx: AuthContext, input: z.infer<typeof assignRoleSchema>) {
  const branchId = parseBranchField(input.branchId);
  const user = await db.user.findFirst({ where: { id: input.userId, organizationId: ctx.orgId } });
  if (!user) throw new NotFoundError();
  await validateBranch(ctx, branchId);
  const role = await assertCanGrantRole(ctx, input.roleId, branchId);
  const scopeKey = branchId ?? "ORG";
  const exists = await db.userRole.findUnique({ where: { userId_roleId_scopeKey: { userId: user.id, roleId: role.id, scopeKey } } });
  if (exists) throw new AppError("El usuario ya tiene ese rol en ese ámbito.");
  await db.$transaction(async (tx) => {
    await tx.userRole.create({ data: { userId: user.id, roleId: role.id, branchId, scopeKey } });
    await audit(ctx, { action: "ASSIGN", entityType: "User", entityId: user.id, branchId, after: { role: role.name, scope: scopeKey } }, tx);
  });
}

export async function removeRole(ctx: AuthContext, userRoleId: string) {
  const ur = await db.userRole.findFirst({ where: { id: userRoleId, user: { organizationId: ctx.orgId } }, include: { role: true } });
  if (!ur) throw new NotFoundError();
  if (ur.userId === ctx.user.id) throw new AppError("No puede retirarse sus propios roles.");
  await assertCanGrantRole(ctx, ur.roleId, ur.branchId);
  if (ur.role.key === "SUPERADMIN") {
    const remaining = await db.userRole.count({ where: { role: { key: "SUPERADMIN", organizationId: ctx.orgId }, NOT: { id: ur.id }, user: { status: "ACTIVE" } } });
    if (remaining === 0) throw new AppError("Debe existir al menos un superadministrador activo.");
  }
  await db.$transaction(async (tx) => {
    await tx.userRole.delete({ where: { id: ur.id } });
    await audit(ctx, { action: "UNASSIGN", entityType: "User", entityId: ur.userId, branchId: ur.branchId, before: { role: ur.role.name, scope: ur.scopeKey } }, tx);
  });
  await invalidateUserSessions(ur.userId);
}

export async function setUserStatus(ctx: AuthContext, input: z.infer<typeof userStatusSchema>) {
  const user = await db.user.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { roles: true } });
  if (!user) throw new NotFoundError();
  if (user.id === ctx.user.id) throw new AppError("No puede cambiar el estado de su propia cuenta.");
  authorize(ctx, "users:manage", null, "Suspender o reactivar cuentas requiere ámbito corporativo.");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { status: input.status } });
    await audit(ctx, { action: "STATUS", entityType: "User", entityId: user.id, before: { status: user.status }, after: { status: input.status }, context: input.reason }, tx);
  });
  if (input.status === "SUSPENDED") await invalidateUserSessions(user.id);
}

export async function resetUserPassword(ctx: AuthContext, userId: string) {
  const user = await db.user.findFirst({ where: { id: userId, organizationId: ctx.orgId } });
  if (!user) throw new NotFoundError();
  authorize(ctx, "users:manage", null);
  if (user.id === ctx.user.id) throw new AppError("Use «Mi cuenta» para cambiar su propia contraseña.");
  const tempPassword = temporaryPassword();
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true, failedLoginCount: 0, lockedUntil: null } });
  await invalidateUserSessions(user.id);
  await audit(ctx, { action: "PASSWORD_RESET", entityType: "User", entityId: user.id });
  return { tempPassword };
}

export async function linkEmployee(ctx: AuthContext, input: z.infer<typeof linkEmployeeSchema>) {
  authorize(ctx, "users:edit", null);
  const user = await db.user.findFirst({ where: { id: input.userId, organizationId: ctx.orgId } });
  if (!user) throw new NotFoundError();
  if (input.employeeId) {
    const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId }, include: { user: true } });
    if (!emp) throw new AppError("Empleado inválido.");
    if (emp.user && emp.user.id !== user.id) throw new AppError("Ese empleado ya está vinculado a otra cuenta.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { employeeId: input.employeeId } });
    await audit(ctx, { action: "UPDATE", entityType: "User", entityId: user.id, before: { employeeId: user.employeeId }, after: { employeeId: input.employeeId } }, tx);
  });
}

export async function saveRole(ctx: AuthContext, input: z.infer<typeof roleSchema>) {
  authorize(ctx, "users:manage", null, "Administrar roles requiere ámbito corporativo.");
  const perms = [...new Set(input.permissions)];
  const unknown = perms.filter((p) => !ALL_PERMISSIONS.includes(p));
  if (unknown.length) throw new AppError("Permisos inválidos.");
  const notHeld = perms.filter((p) => !can(ctx, p, null));
  if (notHeld.length) throw new ForbiddenError(`No puede otorgar permisos que usted no tiene: ${notHeld.slice(0, 3).join(", ")}.`);
  const permRows = await db.permission.findMany({ where: { key: { in: perms } } });
  if (input.id) {
    const role = await db.role.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundError();
    if (role.isSystem) throw new AppError("Los roles del sistema no se modifican. Cree un rol personalizado basado en él.");
    await db.$transaction(async (tx) => {
      await tx.role.update({ where: { id: role.id }, data: { name: input.name, description: input.description, level: input.level } });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      await tx.rolePermission.createMany({ data: permRows.map((p) => ({ roleId: role.id, permissionId: p.id })) });
      await audit(ctx, { action: "UPDATE", entityType: "Role", entityId: role.id, before: { permissions: role.permissions.map((p) => p.permission.key) }, after: { name: input.name, permissions: perms } }, tx);
    });
    const users = await db.userRole.findMany({ where: { roleId: role.id }, select: { userId: true } });
    for (const u of users) await invalidateUserSessions(u.userId);
    return { id: role.id };
  }
  const key = `CUSTOM_${slugify(input.name).toUpperCase().replace(/-/g, "_")}_${randomBytes(2).toString("hex").toUpperCase()}`;
  return db.$transaction(async (tx) => {
    const role = await tx.role.create({ data: { organizationId: ctx.orgId, key, name: input.name, description: input.description, level: input.level, isSystem: false } });
    await tx.rolePermission.createMany({ data: permRows.map((p) => ({ roleId: role.id, permissionId: p.id })) });
    await audit(ctx, { action: "CREATE", entityType: "Role", entityId: role.id, after: { name: input.name, permissions: perms } }, tx);
    return { id: role.id };
  });
}
