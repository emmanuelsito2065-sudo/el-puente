/**
 * Estructura organizacional: departamentos, puestos (con jerarquía) y responsabilidades.
 * El organigrama se construye en tiempo real desde puestos y empleados.
 * Las versiones históricas son instantáneas JSON (OrgChartSnapshot) tomadas a petición.
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit, diff } from "@/server/audit";
import { type AuthContext, assertWriteScope, branchScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { parseBranchField } from "@/server/services/lookups";
import { fullName } from "@/lib/utils";
import type { departmentSchema, positionSchema, responsibilitySchema, snapshotSchema } from "./schemas";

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

export async function savePosition(ctx: AuthContext, input: z.infer<typeof positionSchema>) {
  const branchId = parseBranchField(input.branchId);
  const data = {
    title: input.title, departmentId: input.departmentId, reportsToId: input.reportsToId, branchId, objective: input.objective, functions: input.functions,
    requirements: input.requirements, indicators: input.indicators, authority: input.authority, headcount: input.headcount,
  };
  if (!input.id) {
    assertWriteScope(ctx, "structure:create", branchId);
    return db.$transaction(async (tx) => {
      const p = await tx.position.create({ data: { organizationId: ctx.orgId, ...data } });
      await audit(ctx, { action: "CREATE", entityType: "Position", entityId: p.id, branchId, after: p }, tx);
      return { id: p.id };
    });
  }
  const before = await db.position.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  assertWriteScope(ctx, "structure:edit", before.branchId);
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

export interface OrgNode {
  id: string;
  title: string;
  department: string | null;
  branchId: string | null;
  headcount: number;
  people: { id: string; name: string; branchId: string }[];
  children: OrgNode[];
}

/** Organigrama vivo: árbol de puestos con sus ocupantes (filtrado por sucursal si aplica). */
export async function buildOrgChart(ctx: AuthContext, branchId: string | null): Promise<OrgNode[]> {
  const positions = await db.position.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null, ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}) },
    include: { department: true, employees: { where: { status: { in: ["ACTIVE", "ON_LEAVE"] }, ...(branchId ? { branchId } : {}) } } },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  const nodes = new Map<string, OrgNode>();
  for (const p of positions) {
    nodes.set(p.id, {
      id: p.id, title: p.title, department: p.department?.name ?? null, branchId: p.branchId, headcount: p.headcount,
      people: p.employees.map((e) => ({ id: e.id, name: fullName(e), branchId: e.branchId })), children: [],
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
