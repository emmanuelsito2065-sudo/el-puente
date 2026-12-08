/**
 * Estructura organizacional: departamentos, puestos (con jerarquía) y responsabilidades.
 * El organigrama se construye en tiempo real desde puestos y empleados.
 * Las versiones históricas son instantáneas JSON (OrgChartSnapshot) tomadas a petición.
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit, diff } from "@/server/audit";
import { type AuthContext, assertWriteScope, branchScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { parseBranchField } from "@/server/services/lookups";
import { fullName } from "@/lib/utils";
import { parseDateOnly } from "@/lib/dates";
import { initials, shortName } from "@/lib/org-chart";
import type { departmentSchema, positionSchema, responsibilitySchema, snapshotSchema, addUnderSchema, editChartSchema, moveChartSchema } from "./schemas";

export async function saveDepartment(ctx: AuthContext, input: z.infer<typeof departmentSchema>) {
  const branchId = parseBranchField(input.branchId);
  const data = { name: input.name, code: input.code, description: input.description, parentId: input.parentId, branchId };
  if (input.parentId) {
    if (input.parentId === input.id) throw new AppError("Un departamento no puede depender de sí mismo.");
    const parent = await db.department.findFirst({ where: { id: input.parentId, organizationId: ctx.orgId } });
    if (!parent) throw new AppError("Departamento superior inválido.");
  }
  if (!input.id) {
    assertWriteScope(ctx, "structure:create", branchId);
    return db.$transaction(async (tx) => {
      const d = await tx.department.create({ data: { organizationId: ctx.orgId, ...data } });
      await audit(ctx, { action: "CREATE", entityType: "Department", entityId: d.id, branchId, after: d }, tx);
      return { id: d.id };
    });
  }
  const before = await db.department.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  assertWriteScope(ctx, "structure:edit", before.branchId);
  assertWriteScope(ctx, "structure:edit", branchId);
  return db.$transaction(async (tx) => {
    const after = await tx.department.update({ where: { id: before.id }, data });
    const d = diff(before, after);
    await audit(ctx, { action: "UPDATE", entityType: "Department", entityId: before.id, branchId, before: d.before, after: d.after }, tx);
    return { id: before.id };
  });
}

/** Evita ciclos en la jerarquía de puestos. */
async function assertNoCycle(positionId: string, newParentId: string | null) {
  let cur = newParentId;
  const seen = new Set<string>();
  while (cur) {
    if (cur === positionId) throw new AppError("La relación jerárquica crearía un ciclo.");
    if (seen.has(cur)) break;
    seen.add(cur);
    const p: { reportsToId: string | null } | null = await db.position.findUnique({ where: { id: cur }, select: { reportsToId: true } });
    cur = p?.reportsToId ?? null;
  }
}

/** El jefe y el departamento de un puesto deben ser de su misma sucursal o corporativos (nunca de otra sucursal). */
async function assertSameBranch(ctx: AuthContext, branchId: string | null, reportsToId: string | null, departmentId: string | null) {
  if (reportsToId) {
    const boss = await db.position.findFirst({ where: { id: reportsToId, organizationId: ctx.orgId } });
    if (!boss) throw new AppError("Superior inmediato inválido.");
    if (boss.branchId !== null && boss.branchId !== branchId) throw new AppError("El superior inmediato pertenece a otra sucursal.", 400, { reportsToId: ["Elija un puesto de esta sucursal o corporativo"] });
  }
  if (departmentId) {
    const d = await db.department.findFirst({ where: { id: departmentId, organizationId: ctx.orgId } });
    if (!d) throw new AppError("Departamento inválido.");
    if (d.branchId !== null && d.branchId !== branchId) throw new AppError("El departamento pertenece a otra sucursal.", 400, { departmentId: ["Elija un departamento de esta sucursal o corporativo"] });
  }
}

export async function savePosition(ctx: AuthContext, input: z.infer<typeof positionSchema>) {
  const branchId = parseBranchField(input.branchId);
  const data = {
    title: input.title, departmentId: input.departmentId, reportsToId: input.reportsToId, branchId, objective: input.objective, functions: input.functions,
    requirements: input.requirements, indicators: input.indicators, authority: input.authority, headcount: input.headcount,
  };
  if (!input.id) {
    assertWriteScope(ctx, "structure:create", branchId);
    await assertSameBranch(ctx, branchId, input.reportsToId, input.departmentId);
    return db.$transaction(async (tx) => {
      const p = await tx.position.create({ data: { organizationId: ctx.orgId, ...data } });
      await audit(ctx, { action: "CREATE", entityType: "Position", entityId: p.id, branchId, after: p }, tx);
      return { id: p.id };
    });
  }
  const before = await db.position.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  assertWriteScope(ctx, "structure:edit", before.branchId);
  assertWriteScope(ctx, "structure:edit", branchId);
  await assertSameBranch(ctx, branchId, input.reportsToId, input.departmentId);
  await assertNoCycle(before.id, input.reportsToId);
  return db.$transaction(async (tx) => {
    const after = await tx.position.update({ where: { id: before.id }, data });
    const d = diff(before, after);
    await audit(ctx, { action: "UPDATE", entityType: "Position", entityId: before.id, branchId, before: d.before, after: d.after }, tx);
    return { id: before.id };
  });
}

export async function setStructureArchived(ctx: AuthContext, kind: "Department" | "Position", id: string, archived: boolean) {
  const rec = kind === "Department" ? await db.department.findFirst({ where: { id, organizationId: ctx.orgId } }) : await db.position.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!rec) throw new NotFoundError();
  assertWriteScope(ctx, archived ? "structure:archive" : "structure:restore", rec.branchId);
  if (archived) {
    const count = kind === "Department"
      ? await db.employee.count({ where: { departmentId: id, status: { not: "TERMINATED" } } })
      : await db.employee.count({ where: { positionId: id, status: { not: "TERMINATED" } } });
    if (count) throw new AppError(`Hay ${count} empleado(s) activos asignados. Reasígnelos antes de archivar.`);
  }
  await db.$transaction(async (tx) => {
    if (kind === "Department") await tx.department.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
    else await tx.position.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
    await audit(ctx, { action: archived ? "ARCHIVE" : "RESTORE", entityType: kind, entityId: id, branchId: rec.branchId }, tx);
  });
}

export async function saveResponsibility(ctx: AuthContext, input: z.infer<typeof responsibilitySchema>) {
  const pos = await db.position.findFirst({ where: { id: input.positionId, organizationId: ctx.orgId } });
  if (!pos) throw new NotFoundError();
  assertWriteScope(ctx, "structure:edit", pos.branchId);
  return db.$transaction(async (tx) => {
    const count = await tx.positionResponsibility.count({ where: { positionId: pos.id } });
    const r = input.id
      ? await tx.positionResponsibility.update({ where: { id: input.id }, data: { description: input.description, frequency: input.frequency, evidence: input.evidence } })
      : await tx.positionResponsibility.create({ data: { positionId: pos.id, description: input.description, frequency: input.frequency, evidence: input.evidence, sortOrder: count } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Position", entityId: pos.id, branchId: pos.branchId, after: { responsibility: r.description, frequency: r.frequency }, context: "Responsabilidad del puesto" }, tx);
    return { id: r.id };
  });
}

export async function deleteResponsibility(ctx: AuthContext, id: string) {
  const r = await db.positionResponsibility.findUnique({ where: { id }, include: { position: true } });
  if (!r || r.position.organizationId !== ctx.orgId) throw new NotFoundError();
  assertWriteScope(ctx, "structure:edit", r.position.branchId);
  await db.$transaction(async (tx) => {
    await tx.positionResponsibility.delete({ where: { id } });
    await audit(ctx, { action: "DELETE", entityType: "Position", entityId: r.positionId, branchId: r.position.branchId, before: { responsibility: r.description }, context: "Responsabilidad eliminada" }, tx);
  });
}

export interface OrgPerson {
  id: string;
  /** Nombre del cuadro: «Mario R.» */
  name: string;
  fullName: string;
  initials: string;
  hasPhoto: boolean;
  branchId: string;
}

export interface OrgNode {
  id: string;
  title: string;
  department: string | null;
  departmentId: string | null;
  branchId: string | null;
  reportsToId: string | null;
  headcount: number;
  people: OrgPerson[];
  children: OrgNode[];
}

/**
 * Organigrama vivo (O1):
 *  - branchId = null → organigrama GENERAL: puestos corporativos (dueños, dirección…) y, debajo, el puesto principal
 *    de cada sucursal que reporta a un puesto corporativo (su gerente).
 *  - branchId = sucursal → solo los puestos de esa sucursal (empieza con su gerente). Nunca se mezclan sucursales.
 */
export async function buildOrgChart(ctx: AuthContext, branchId: string | null): Promise<OrgNode[]> {
  const all = await db.position.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null, ...(branchId ? { branchId } : {}) },
    include: { department: true, employees: { where: { status: { in: ["ACTIVE", "ON_LEAVE"] }, ...(branchId ? { branchId } : {}) }, orderBy: { firstName: "asc" } } },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  const corporateIds = new Set(all.filter((p) => p.branchId === null).map((p) => p.id));
  const positions = branchId ? all : all.filter((p) => p.branchId === null || (p.reportsToId !== null && corporateIds.has(p.reportsToId)));
  const nodes = new Map<string, OrgNode>();
  for (const p of positions) {
    nodes.set(p.id, {
      id: p.id, title: p.title, department: p.department?.name ?? null, departmentId: p.departmentId, branchId: p.branchId, reportsToId: p.reportsToId, headcount: p.headcount,
      people: p.employees.map((e) => ({ id: e.id, name: shortName(e.firstName, e.lastName), fullName: fullName(e), initials: initials(e.firstName, e.lastName), hasPhoto: !!e.photoDocumentId, branchId: e.branchId })),
      children: [],
    });
  }
  const roots: OrgNode[] = [];
  for (const p of positions) {
    const n = nodes.get(p.id)!;
    if (p.reportsToId && nodes.has(p.reportsToId)) nodes.get(p.reportsToId)!.children.push(n);
    else roots.push(n);
  }
  return roots;
}

async function loadPosition(ctx: AuthContext, id: string) {
  const p = await db.position.findFirst({ where: { id, organizationId: ctx.orgId, archivedAt: null } });
  if (!p) throw new NotFoundError();
  return p;
}

/** Coloca a un colaborador en un puesto (con su historial). Mismo criterio de sucursal que el expediente. */
async function assignEmployeeToPosition(ctx: AuthContext, tx: Tx, employeeId: string, position: { id: string; branchId: string | null; departmentId: string | null; reportsToId: string | null; title: string }) {
  const e = await tx.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId, status: { not: "TERMINATED" } } });
  if (!e) throw new AppError("Colaborador inválido.");
  if (position.branchId && position.branchId !== e.branchId) throw new AppError("El colaborador trabaja en otra sucursal; elija a alguien de esta sucursal.");
  assertWriteScope(ctx, "hr:edit", e.branchId);
  // Su jefe directo pasa a ser quien ocupa el puesto superior (si es de la misma sucursal).
  let managerId = e.managerId;
  if (position.reportsToId) {
    const boss = await tx.employee.findFirst({ where: { positionId: position.reportsToId, branchId: e.branchId, status: { in: ["ACTIVE", "ON_LEAVE"] }, id: { not: e.id } }, orderBy: { hireDate: "asc" } });
    if (boss) managerId = boss.id;
  }
  await tx.employee.update({ where: { id: e.id }, data: { positionId: position.id, departmentId: position.departmentId ?? e.departmentId, managerId } });
  await tx.employeeHistory.create({
    data: {
      employeeId: e.id, type: "POSITION_CHANGE", effectiveDate: parseDateOnly(new Date().toISOString().slice(0, 10)), createdById: ctx.user.id,
      description: `Asignado al puesto «${position.title}» desde el organigrama`, data: { from: { positionId: e.positionId }, to: { positionId: position.id } },
    },
  });
  await audit(ctx, { action: "UPDATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, after: { positionId: position.id }, context: "Asignación desde el organigrama" }, tx);
}

/** O3 «+ Agregar debajo»: crea un puesto bajo otro (o en la raíz) y opcionalmente coloca a un colaborador. */
export async function addPositionUnder(ctx: AuthContext, input: z.infer<typeof addUnderSchema>) {
  const parent = input.parentId ? await loadPosition(ctx, input.parentId) : null;
  // El puesto nuevo pertenece a la sucursal del jefe; si el jefe es corporativo, a la sucursal del organigrama que se está editando.
  const branchId = parent?.branchId ?? parseBranchField(input.chartBranchId);
  assertWriteScope(ctx, "structure:create", branchId);
  if (input.departmentId && !(await db.department.findFirst({ where: { id: input.departmentId, organizationId: ctx.orgId, archivedAt: null, OR: [{ branchId }, { branchId: null }] } }))) throw new AppError("El departamento pertenece a otra sucursal.");
  return db.$transaction(async (tx) => {
    const count = parent ? await tx.position.count({ where: { reportsToId: parent.id } }) : 0;
    const p = await tx.position.create({ data: { organizationId: ctx.orgId, branchId, title: input.title, departmentId: input.departmentId, reportsToId: parent?.id ?? null, headcount: input.headcount, sortOrder: count } });
    await audit(ctx, { action: "CREATE", entityType: "Position", entityId: p.id, branchId, after: { title: p.title, reportsToId: p.reportsToId }, context: "Creado desde el organigrama" }, tx);
    if (input.employeeId) await assignEmployeeToPosition(ctx, tx, input.employeeId, p);
    return { id: p.id };
  });
}

/** O3 «Editar»: nombre, departamento, plazas y (opcional) agregar un colaborador al puesto. */
export async function editChartPosition(ctx: AuthContext, input: z.infer<typeof editChartSchema>) {
  const before = await loadPosition(ctx, input.id);
  assertWriteScope(ctx, "structure:edit", before.branchId);
  if (input.departmentId && !(await db.department.findFirst({ where: { id: input.departmentId, organizationId: ctx.orgId, archivedAt: null, OR: [{ branchId: before.branchId }, { branchId: null }] } }))) throw new AppError("El departamento pertenece a otra sucursal.");
  return db.$transaction(async (tx) => {
    const after = await tx.position.update({ where: { id: before.id }, data: { title: input.title, departmentId: input.departmentId, headcount: input.headcount } });
    const d = diff(before, after);
    await audit(ctx, { action: "UPDATE", entityType: "Position", entityId: before.id, branchId: before.branchId, before: d.before, after: d.after, context: "Editado desde el organigrama" }, tx);
    if (input.employeeId) await assignEmployeeToPosition(ctx, tx, input.employeeId, after);
    return { id: before.id };
  });
}

/** O3 «Cambiar de jefe». */
export async function moveChartPosition(ctx: AuthContext, input: z.infer<typeof moveChartSchema>) {
  const p = await loadPosition(ctx, input.id);
  assertWriteScope(ctx, "structure:edit", p.branchId);
  if (input.reportsToId) {
    const boss = await loadPosition(ctx, input.reportsToId);
    if (boss.branchId !== null && boss.branchId !== p.branchId) throw new AppError("El nuevo jefe pertenece a otra sucursal.");
  }
  await assertNoCycle(p.id, input.reportsToId);
  await db.$transaction(async (tx) => {
    await tx.position.update({ where: { id: p.id }, data: { reportsToId: input.reportsToId } });
    await audit(ctx, { action: "UPDATE", entityType: "Position", entityId: p.id, branchId: p.branchId, before: { reportsToId: p.reportsToId }, after: { reportsToId: input.reportsToId }, context: "Cambio de jefe desde el organigrama" }, tx);
  });
}

/** Quita a un colaborador de su puesto (queda «sin puesto»; su expediente no se toca). */
export async function unassignFromPosition(ctx: AuthContext, employeeId: string) {
  const e = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId } });
  if (!e || !e.positionId) throw new NotFoundError();
  assertWriteScope(ctx, "hr:edit", e.branchId);
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { positionId: null } });
    await tx.employeeHistory.create({ data: { employeeId: e.id, type: "POSITION_CHANGE", effectiveDate: parseDateOnly(new Date().toISOString().slice(0, 10)), createdById: ctx.user.id, description: "Retirado de su puesto desde el organigrama", data: { from: { positionId: e.positionId }, to: { positionId: null } } } });
    await audit(ctx, { action: "UPDATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, before: { positionId: e.positionId }, after: { positionId: null }, context: "Retirado del puesto desde el organigrama" }, tx);
  });
}

export async function saveSnapshot(ctx: AuthContext, input: z.infer<typeof snapshotSchema>) {
  assertWriteScope(ctx, "structure:edit", input.branchId);
  const tree = await buildOrgChart(ctx, input.branchId);
  return db.$transaction(async (tx) => {
    const s = await tx.orgChartSnapshot.create({ data: { organizationId: ctx.orgId, branchId: input.branchId, label: input.label, data: tree as unknown as Prisma.InputJsonValue, createdById: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "OrgChartSnapshot", entityId: s.id, branchId: input.branchId, after: { label: input.label } }, tx);
    return { id: s.id };
  });
}

export function departmentScope(ctx: AuthContext) {
  return branchScope(ctx, "structure:view", { corporateVisible: true });
}
