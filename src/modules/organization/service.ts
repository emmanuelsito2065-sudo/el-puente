/**
 * Empresa y sucursales.
 * - Las sucursales nunca se eliminan: se suspenden o archivan, preservando su historial.
 * - Crear sucursales es una operación corporativa (organization:create con ámbito "*").
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit, diff } from "@/server/audit";
import { type AuthContext, authorize } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { parseDateOnly } from "@/lib/dates";
import { syncSettingFromRecord } from "@/server/services/settings";
import type { organizationSchema, branchSchema, branchStatusSchema, TEMPLATE_PARTS } from "./schemas";

export async function updateOrganization(ctx: AuthContext, input: z.infer<typeof organizationSchema>) {
  authorize(ctx, "organization:edit", null);
  const before = await db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
  await db.$transaction(async (tx) => {
    const after = await tx.organization.update({ where: { id: ctx.orgId }, data: input });
    // La zona horaria y el horario de la empresa son el valor corporativo que heredan todas las sucursales
    if (after.timezone !== before.timezone) await syncSettingFromRecord(tx, ctx, "general.timezone", null, after.timezone, "Actualizado desde los datos de la empresa");
    if ((after.adminHours ?? "") !== (before.adminHours ?? "")) await syncSettingFromRecord(tx, ctx, "general.adminHours", null, after.adminHours ?? "", "Actualizado desde los datos de la empresa");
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

/** Evita sucursales con el mismo nombre o código (sin distinguir mayúsculas). */
async function assertUnique(ctx: AuthContext, input: { code: string; name: string }, exceptId?: string) {
  const dup = await db.branch.findFirst({
    where: { organizationId: ctx.orgId, ...(exceptId ? { NOT: { id: exceptId } } : {}), OR: [{ name: { equals: input.name, mode: "insensitive" } }, { code: { equals: input.code, mode: "insensitive" } }] },
  });
  if (dup) {
    const field = dup.code.toLowerCase() === input.code.toLowerCase() ? "code" : "name";
    throw new AppError(field === "code" ? `Ya existe una sucursal con el código ${dup.code}.` : `Ya existe una sucursal llamada «${dup.name}».`, 400, { [field]: ["Duplicado"] });
  }
}

type Part = (typeof TEMPLATE_PARTS)[number];

/**
 * Copia a una sucursal nueva la configuración PROPIA de una sucursal modelo. Lo corporativo no se copia
 * porque ya se hereda automáticamente. Nunca se copian datos operativos (personal, finanzas, tareas,
 * clientes, documentos, activos…): cada sucursal empieza con su operación limpia y aislada.
 */
async function copyFromTemplate(tx: Tx, ctx: AuthContext, templateId: string, templateName: string, newId: string, parts: Part[]) {
  const counts: Record<string, number> = {};
  const note = `Copiado de la sucursal modelo «${templateName}»`;

  if (parts.includes("SETTINGS")) {
    const rows = await tx.setting.findMany({ where: { organizationId: ctx.orgId, scopeKey: templateId } });
    for (const r of rows) {
      await tx.setting.create({ data: { organizationId: ctx.orgId, branchId: newId, scopeKey: newId, key: r.key, value: r.value as Prisma.InputJsonValue, reason: note, updatedById: ctx.user.id } });
      await tx.settingHistory.create({ data: { organizationId: ctx.orgId, branchId: newId, key: r.key, action: "OVERRIDE", newValue: r.value as Prisma.InputJsonValue, reason: note, changedById: ctx.user.id } });
      if (r.key === "general.timezone" || r.key === "general.adminHours") {
        await tx.branch.update({ where: { id: newId }, data: { [r.key === "general.timezone" ? "timezone" : "adminHours"]: String(r.value) } });
      }
    }
    counts.parametros = rows.length;
  }

  if (parts.includes("STRUCTURE")) {
    const depts = await tx.department.findMany({ where: { organizationId: ctx.orgId, branchId: templateId, archivedAt: null }, orderBy: { createdAt: "asc" } });
    const deptMap = new Map<string, string>();
    for (const d of depts) {
      const n = await tx.department.create({ data: { organizationId: ctx.orgId, branchId: newId, name: d.name, code: d.code, description: d.description } });
      deptMap.set(d.id, n.id);
    }
    for (const d of depts) {
      // Superior: si era de la sucursal modelo se reasigna a la copia; si era corporativo se conserva
      if (d.parentId) await tx.department.update({ where: { id: deptMap.get(d.id)! }, data: { parentId: deptMap.get(d.parentId) ?? d.parentId } });
    }
    const positions = await tx.position.findMany({ where: { organizationId: ctx.orgId, branchId: templateId, archivedAt: null }, include: { responsibilities: true }, orderBy: { createdAt: "asc" } });
    const posMap = new Map<string, string>();
    for (const p of positions) {
      const n = await tx.position.create({
        data: {
          organizationId: ctx.orgId, branchId: newId, title: p.title, objective: p.objective, functions: p.functions, requirements: p.requirements, indicators: p.indicators,
          authority: p.authority, headcount: p.headcount, sortOrder: p.sortOrder, departmentId: p.departmentId ? deptMap.get(p.departmentId) ?? p.departmentId : null,
          responsibilities: { create: p.responsibilities.map((r) => ({ description: r.description, frequency: r.frequency, evidence: r.evidence, sortOrder: r.sortOrder })) },
        },
      });
      posMap.set(p.id, n.id);
    }
    for (const p of positions) {
      if (p.reportsToId) await tx.position.update({ where: { id: posMap.get(p.id)! }, data: { reportsToId: posMap.get(p.reportsToId) ?? p.reportsToId } });
    }
    counts.departamentos = depts.length;
    counts.puestos = positions.length;
  }

  if (parts.includes("SHIFTS")) {
    const shifts = await tx.shift.findMany({ where: { organizationId: ctx.orgId, branchId: templateId, archivedAt: null } });
    for (const sh of shifts) await tx.shift.create({ data: { organizationId: ctx.orgId, branchId: newId, name: sh.name, startTime: sh.startTime, endTime: sh.endTime, breakMinutes: sh.breakMinutes, color: sh.color } });
    counts.turnos = shifts.length;
  }

  if (parts.includes("CHECKLISTS")) {
    const lists = await tx.checklistTemplate.findMany({ where: { organizationId: ctx.orgId, branchId: templateId, isActive: true }, include: { items: true } });
    for (const l of lists) {
      await tx.checklistTemplate.create({
        data: { organizationId: ctx.orgId, branchId: newId, name: l.name, area: l.area, description: l.description, frequency: l.frequency, items: { create: l.items.map((i) => ({ text: i.text, required: i.required, sortOrder: i.sortOrder })) } },
      });
    }
    counts.listas = lists.length;
  }

  if (parts.includes("PROCEDURES")) {
    // Se copian como BORRADOR: cada sucursal debe aprobar su propia versión. Mientras tanto,
    // el personal sigue viendo el procedimiento corporativo vigente.
    const procs = await tx.procedure.findMany({ where: { organizationId: ctx.orgId, branchId: templateId, status: { not: "ARCHIVED" } } });
    for (const pr of procs) {
      if (pr.baseProcedureId) {
        const base = await tx.procedure.findUnique({ where: { id: pr.baseProcedureId } });
        if (!base || base.status === "ARCHIVED") continue;
      }
      const n = await tx.procedure.create({
        data: {
          organizationId: ctx.orgId, branchId: newId, baseProcedureId: pr.baseProcedureId, code: pr.code, title: pr.title, kind: pr.kind, objective: pr.objective,
          scope: pr.scope, resources: pr.resources, evidence: pr.evidence, frequency: pr.frequency, steps: pr.steps as Prisma.InputJsonValue,
          departmentId: pr.departmentId, positionId: pr.positionId, ownerUserId: ctx.user.id, approverUserId: pr.approverUserId,
          overrideReason: pr.baseProcedureId ? `${note}. ${pr.overrideReason ?? ""}`.trim() : null, createdById: ctx.user.id, status: "DRAFT",
        },
      });
      await tx.procedureVersion.create({ data: { procedureId: n.id, version: 1, snapshot: { title: n.title, kind: n.kind, objective: n.objective, scope: n.scope, resources: n.resources, evidence: n.evidence, frequency: n.frequency, steps: n.steps, departmentId: n.departmentId, positionId: n.positionId } as Prisma.InputJsonValue, changeNote: note, createdById: ctx.user.id } });
    }
    counts.procedimientos = procs.length;
  }
  return counts;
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
    await assertUnique(ctx, input);
    await validateManager(ctx, input.managerEmployeeId, "__new__");
    let template: { id: string; name: string } | null = null;
    if (input.templateBranchId) {
      template = await db.branch.findFirst({ where: { id: input.templateBranchId, organizationId: ctx.orgId }, select: { id: true, name: true } });
      if (!template) throw new AppError("La sucursal modelo no existe.");
      if (!input.copy.length) throw new AppError("Eligió una sucursal modelo: marque qué desea copiar.", 400, { copy: ["Seleccione al menos una opción"] });
    }
    return db.$transaction(async (tx) => {
      const b = await tx.branch.create({ data: { organizationId: ctx.orgId, ...data, timezone: null, adminHours: null } });
      const copied = template ? await copyFromTemplate(tx, ctx, template.id, template.name, b.id, input.copy) : {};
      // Lo capturado en la ficha prevalece sobre lo copiado de la sucursal modelo
      if (data.timezone) await syncSettingFromRecord(tx, ctx, "general.timezone", b.id, data.timezone, "Capturado al crear la sucursal");
      if (data.adminHours) await syncSettingFromRecord(tx, ctx, "general.adminHours", b.id, data.adminHours, "Capturado al crear la sucursal");
      if (data.timezone || data.adminHours) await tx.branch.update({ where: { id: b.id }, data: { ...(data.timezone ? { timezone: data.timezone } : {}), ...(data.adminHours ? { adminHours: data.adminHours } : {}) } });
      await audit(ctx, { action: "CREATE", entityType: "Branch", entityId: b.id, branchId: b.id, after: { code: b.code, name: b.name, template: template?.name ?? null, copied } }, tx);
      return { id: b.id };
    });
  }
  const before = await db.branch.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  authorize(ctx, "organization:edit", before.id);
  await assertUnique(ctx, input, before.id);
  await validateManager(ctx, input.managerEmployeeId, before.id);
  return db.$transaction(async (tx) => {
    const after = await tx.branch.update({ where: { id: before.id }, data });
    // Vacío = la sucursal vuelve a heredar el valor corporativo
    if ((after.timezone ?? "") !== (before.timezone ?? "")) await syncSettingFromRecord(tx, ctx, "general.timezone", before.id, after.timezone, "Actualizado desde la ficha de la sucursal");
    if ((after.adminHours ?? "") !== (before.adminHours ?? "")) await syncSettingFromRecord(tx, ctx, "general.adminHours", before.id, after.adminHours, "Actualizado desde la ficha de la sucursal");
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

/** Pasos de puesta en marcha de una sucursal, calculados con datos reales (solo lectura). */
export async function branchReadiness(orgId: string, branchId: string) {
  const [branch, users, accounts, employees, shifts] = await Promise.all([
    db.branch.findUniqueOrThrow({ where: { id: branchId }, select: { managerEmployeeId: true } }),
    db.userRole.count({ where: { branchId, user: { status: "ACTIVE" } } }),
    db.financialAccount.count({ where: { organizationId: orgId, branchId, archivedAt: null } }),
    db.employee.count({ where: { branchId, status: { in: ["ACTIVE", "ON_LEAVE"] } } }),
    db.shift.count({ where: { organizationId: orgId, archivedAt: null, OR: [{ branchId }, { branchId: null }] } }),
  ]);
  return [
    { done: employees > 0, label: "Registrar al personal de la sucursal", href: "/rh" },
    { done: !!branch.managerEmployeeId, label: "Asignar responsable de la sucursal", href: `/empresa/sucursales/${branchId}` },
    { done: users > 0, label: "Dar acceso a usuarios con rol en esta sucursal (p. ej. gerente)", href: "/configuracion/usuarios" },
    { done: accounts > 0, label: "Registrar su caja o cuenta bancaria propia (Finanzas)", href: "/finanzas/catalogos" },
    { done: shifts > 0, label: "Contar con turnos (corporativos o propios)", href: "/horarios/turnos" },
  ];
}
