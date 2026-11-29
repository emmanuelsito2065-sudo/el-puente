/**
 * Empresa y sucursales.
 * - Las sucursales nunca se eliminan: se suspenden o archivan, preservando su historial.
 * - Crear sucursales es una operación corporativa (organization:create con ámbito "*").
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit, diff } from "@/server/audit";
import { type AuthContext, authorize } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { parseDateOnly } from "@/lib/dates";
import type { organizationSchema, branchSchema, branchStatusSchema } from "./schemas";

export async function updateOrganization(ctx: AuthContext, input: z.infer<typeof organizationSchema>) {
  authorize(ctx, "organization:edit", null);
  const before = await db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
  await db.$transaction(async (tx) => {
    const after = await tx.organization.update({ where: { id: ctx.orgId }, data: input });
    const d = diff(before, after);
    await audit(ctx, { action: "UPDATE", entityType: "Organization", entityId: ctx.orgId, before: d.before, after: d.after }, tx);
  });
}

async function validateManager(ctx: AuthContext, employeeId: string | null, branchId?: string) {
  if (!employeeId) return;
  const emp = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId, status: { not: "TERMINATED" } } });
  if (!emp) throw new AppError("El responsable seleccionado no es un empleado activo.");
  if (branchId) {
    const other = await db.branch.findFirst({ where: { managerEmployeeId: employeeId, NOT: { id: branchId } } });
    if (other) throw new AppError(`Ese empleado ya es responsable de ${other.name}.`);
  }
}

export async function saveBranch(ctx: AuthContext, input: z.infer<typeof branchSchema>) {
  const data = {
    code: input.code,
    name: input.name,
    address: input.address,
    phone: input.phone,
    email: input.email,
    openedAt: input.openedAt ? parseDateOnly(input.openedAt) : null,
    timezone: input.timezone,
    adminHours: input.adminHours,
    managerEmployeeId: input.managerEmployeeId,
    notes: input.notes,
  };
  if (!input.id) {
    authorize(ctx, "organization:create", null, "Solo usuarios corporativos pueden registrar nuevas sucursales.");
    await validateManager(ctx, input.managerEmployeeId);
    return db.$transaction(async (tx) => {
      const b = await tx.branch.create({ data: { organizationId: ctx.orgId, ...data } });
      await audit(ctx, { action: "CREATE", entityType: "Branch", entityId: b.id, branchId: b.id, after: b }, tx);
      return { id: b.id };
    });
  }
  const before = await db.branch.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  authorize(ctx, "organization:edit", before.id);
  await validateManager(ctx, input.managerEmployeeId, before.id);
  return db.$transaction(async (tx) => {
    const after = await tx.branch.update({ where: { id: before.id }, data });
    const d = diff(before, after);
    await audit(ctx, { action: "UPDATE", entityType: "Branch", entityId: before.id, branchId: before.id, before: d.before, after: d.after }, tx);
    return { id: before.id };
  });
}

export async function setBranchStatus(ctx: AuthContext, input: z.infer<typeof branchStatusSchema>) {
  const b = await db.branch.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!b) throw new NotFoundError();
  const perm = input.status === "ARCHIVED" ? "organization:archive" : input.status === "ACTIVE" && b.status === "ARCHIVED" ? "organization:restore" : "organization:edit";
  authorize(ctx, perm, null, "Suspender, archivar o reactivar sucursales es una decisión corporativa.");
  if (input.status !== "ACTIVE" && !input.reason) throw new AppError("Indique el motivo del cambio de estado.");
  if (input.status === "ARCHIVED") {
    const active = await db.employee.count({ where: { branchId: b.id, status: { in: ["ACTIVE", "ON_LEAVE"] } } });
    if (active > 0) throw new AppError(`La sucursal tiene ${active} empleado(s) activo(s). Reasígnelos antes de archivarla.`);
  }
  await db.$transaction(async (tx) => {
    await tx.branch.update({ where: { id: b.id }, data: { status: input.status, archivedAt: input.status === "ARCHIVED" ? new Date() : null } });
    await audit(ctx, { action: "STATUS", entityType: "Branch", entityId: b.id, branchId: b.id, before: { status: b.status }, after: { status: input.status }, context: input.reason }, tx);
  });
}

export async function branchIndicators(branchId: string) {
  const [employees, openVacancies, openTasks, pendingMaintenance, openIncidents, assets] = await Promise.all([
    db.employee.count({ where: { branchId, status: { in: ["ACTIVE", "ON_LEAVE"] } } }),
    db.jobVacancy.count({ where: { branchId, status: "PUBLISHED" } }),
    db.task.count({ where: { branchId, status: { in: ["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED"] }, archivedAt: null } }),
    db.maintenanceRequest.count({ where: { branchId, status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] } } }),
    db.incident.count({ where: { branchId, status: { not: "CLOSED" } } }),
    db.asset.count({ where: { branchId, archivedAt: null } }),
  ]);
  return { employees, openVacancies, openTasks, pendingMaintenance, openIncidents, assets };
}
