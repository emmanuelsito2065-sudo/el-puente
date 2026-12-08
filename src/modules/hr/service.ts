/**
 * Recursos humanos: expediente digital del empleado.
 *  - El historial laboral (EmployeeHistory) es de solo inserción: actualizar un dato nunca borra historia.
 *  - Compensación: solo visible con hr:view_compensation y editable con hr:edit_compensation.
 *  - Datos personales sensibles (domicilio, RFC, CURP, NSS, emergencia): hr:view_private.
 *  - Un empleado puede existir sin cuenta de acceso.
 */
import type { z } from "zod";
import type { Prisma, Employee } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, can, authorize } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { parseDateOnly } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { notify } from "@/server/services/notifications";
import type { createEmployeeSchema, updateEmployeeSchema, terminateSchema, statusSchema, historyEventSchema, trainingSchema } from "./schemas";

export const PRIVATE_FIELDS = ["birthDate", "address", "emergencyContactName", "emergencyContactPhone", "emergencyRelation", "rfc", "curp", "nss"] as const;
export const COMPENSATION_FIELDS = ["salary", "payPeriod"] as const;

/** Elimina del objeto los campos que el usuario no está autorizado a ver (minimización en servidor). */
export function redactEmployee<T extends Partial<Employee>>(ctx: AuthContext, e: T, isSelf = false): T {
  const out = { ...e };
  const branchId = e.branchId ?? undefined;
  if (!isSelf && !can(ctx, "hr:view_private", branchId)) for (const f of PRIVATE_FIELDS) delete (out as Record<string, unknown>)[f];
  if (!isSelf && !can(ctx, "hr:view_compensation", branchId)) for (const f of COMPENSATION_FIELDS) delete (out as Record<string, unknown>)[f];
  return out;
}

async function nextEmployeeNumber(tx: Tx, orgId: string) {
  const count = await tx.employee.count({ where: { organizationId: orgId } });
  for (let i = count + 1; i < count + 1000; i++) {
    const n = `EMP-${String(i).padStart(4, "0")}`;
    if (!(await tx.employee.findFirst({ where: { organizationId: orgId, employeeNumber: n } }))) return n;
  }
  throw new AppError("No fue posible generar el número de empleado.");
}

async function validateRefs(ctx: AuthContext, i: { branchId: string; departmentId: string | null; positionId: string | null; managerId: string | null }, selfId?: string) {
  const branch = await db.branch.findFirst({ where: { id: i.branchId, organizationId: ctx.orgId } });
  if (!branch) throw new AppError("Sucursal inválida.");
  if (branch.status !== "ACTIVE") throw new AppError("La sucursal no está activa.");
  // Sucursales nunca se mezclan: departamento y puesto deben ser de la misma sucursal o corporativos.
  const sameOrCorporate = { OR: [{ branchId: i.branchId }, { branchId: null }] };
  if (i.departmentId && !(await db.department.findFirst({ where: { id: i.departmentId, organizationId: ctx.orgId, archivedAt: null, ...sameOrCorporate } }))) throw new AppError("El departamento no existe o pertenece a otra sucursal.", 400, { departmentId: ["Elija un departamento de esta sucursal"] });
  if (i.positionId && !(await db.position.findFirst({ where: { id: i.positionId, organizationId: ctx.orgId, archivedAt: null, ...sameOrCorporate } }))) throw new AppError("El puesto no existe o pertenece a otra sucursal.", 400, { positionId: ["Elija un puesto de esta sucursal"] });
  if (i.managerId) {
    if (i.managerId === selfId) throw new AppError("Un empleado no puede ser su propio responsable.");
    if (!(await db.employee.findFirst({ where: { id: i.managerId, organizationId: ctx.orgId, status: { not: "TERMINATED" }, branchId: i.branchId } }))) throw new AppError("El responsable no existe o trabaja en otra sucursal.", 400, { managerId: ["Elija a alguien de esta sucursal"] });
  }
}

type CreateInput = z.infer<typeof createEmployeeSchema>;

export async function createEmployee(ctx: AuthContext, input: CreateInput, tx?: Tx) {
  assertWriteScope(ctx, "hr:create", input.branchId);
  if (input.salary && !can(ctx, "hr:edit_compensation", input.branchId)) throw new ForbiddenError("No tiene permiso para registrar compensación. Deje el campo vacío para que RR. HH. lo complete.");
  await validateRefs(ctx, input);
  const run = async (t: Tx) => {
    const employeeNumber = input.employeeNumber || (await nextEmployeeNumber(t, ctx.orgId));
    const e = await t.employee.create({
      data: {
        organizationId: ctx.orgId, branchId: input.branchId, departmentId: input.departmentId, positionId: input.positionId, managerId: input.managerId,
        employeeNumber, firstName: input.firstName, lastName: input.lastName, secondLastName: input.secondLastName,
        birthDate: input.birthDate ? parseDateOnly(input.birthDate) : null, email: input.email, phone: input.phone, address: input.address,
        emergencyContactName: input.emergencyContactName, emergencyContactPhone: input.emergencyContactPhone, emergencyRelation: input.emergencyRelation,
        rfc: input.rfc, curp: input.curp, nss: input.nss, hireDate: parseDateOnly(input.hireDate), employmentType: input.employmentType,
        salary: input.salary, payPeriod: input.payPeriod ?? null, scheduleNotes: input.scheduleNotes, applicationId: input.applicationId ?? null, createdById: ctx.user.id,
      },
    });
    await t.employeeHistory.create({
      data: {
        employeeId: e.id, type: "HIRE", effectiveDate: e.hireDate, createdById: ctx.user.id,
        description: input.applicationId ? "Contratación desde proceso de reclutamiento" : "Alta de empleado",
        data: { branchId: e.branchId, positionId: e.positionId, departmentId: e.departmentId, employmentType: e.employmentType, ...(input.salary ? { salary: input.salary, payPeriod: input.payPeriod } : {}) },
      },
    });
    await audit(ctx, { action: "CREATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, after: { employeeNumber, name: fullName(e), positionId: e.positionId } }, t);
    return { id: e.id };
  };
  return tx ? run(tx) : db.$transaction(run);
}

export async function updateEmployee(ctx: AuthContext, input: z.infer<typeof updateEmployeeSchema>) {
  const before = await db.employee.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  if (before.status === "TERMINATED") throw new AppError("El empleado está dado de baja. Registre una recontratación para modificarlo.");
  assertWriteScope(ctx, "hr:edit", before.branchId);
  if (input.branchId !== before.branchId) assertWriteScope(ctx, "hr:edit", input.branchId);
  await validateRefs(ctx, input, before.id);

  const canPrivate = can(ctx, "hr:view_private", before.branchId);
  const canComp = can(ctx, "hr:edit_compensation", before.branchId);
  const newSalary = input.salary ?? null;
  const oldSalary = before.salary?.toFixed(2) ?? null;
  const compChanged = canComp && (newSalary !== oldSalary || (input.payPeriod ?? null) !== before.payPeriod);

  const data: Prisma.EmployeeUncheckedUpdateInput = {
    firstName: input.firstName, lastName: input.lastName, secondLastName: input.secondLastName, employeeNumber: input.employeeNumber || before.employeeNumber,
    email: input.email, phone: input.phone, branchId: input.branchId, departmentId: input.departmentId, positionId: input.positionId, managerId: input.managerId,
    hireDate: parseDateOnly(input.hireDate), employmentType: input.employmentType, scheduleNotes: input.scheduleNotes,
  };
  // Los campos que el usuario no puede ver tampoco puede sobrescribirlos (se conservan).
  if (canPrivate) Object.assign(data, {
    birthDate: input.birthDate ? parseDateOnly(input.birthDate) : null, address: input.address, emergencyContactName: input.emergencyContactName,
    emergencyContactPhone: input.emergencyContactPhone, emergencyRelation: input.emergencyRelation, rfc: input.rfc, curp: input.curp, nss: input.nss,
  });
  if (canComp) Object.assign(data, { salary: newSalary, payPeriod: input.payPeriod ?? null });

  const today = parseDateOnly(new Date().toISOString().slice(0, 10));
  await db.$transaction(async (tx) => {
    const after = await tx.employee.update({ where: { id: before.id }, data });
    const events: { type: "POSITION_CHANGE" | "BRANCH_CHANGE" | "COMPENSATION_CHANGE" | "SCHEDULE_CHANGE"; description: string; data: Prisma.InputJsonValue }[] = [];
    if (before.positionId !== after.positionId || before.departmentId !== after.departmentId) events.push({ type: "POSITION_CHANGE", description: "Cambio de puesto o departamento", data: { from: { positionId: before.positionId, departmentId: before.departmentId }, to: { positionId: after.positionId, departmentId: after.departmentId } } });
    if (before.branchId !== after.branchId) events.push({ type: "BRANCH_CHANGE", description: "Cambio de sucursal", data: { from: before.branchId, to: after.branchId } });
    if (compChanged) events.push({ type: "COMPENSATION_CHANGE", description: "Cambio autorizado de compensación", data: { from: { salary: oldSalary, payPeriod: before.payPeriod }, to: { salary: newSalary, payPeriod: input.payPeriod ?? null } } });
    if ((before.scheduleNotes ?? "") !== (after.scheduleNotes ?? "")) events.push({ type: "SCHEDULE_CHANGE", description: "Cambio de horario de referencia", data: { from: before.scheduleNotes, to: after.scheduleNotes } });
    for (const ev of events) {
      await tx.employeeHistory.create({ data: { employeeId: before.id, type: ev.type, effectiveDate: today, description: input.changeReason ? `${ev.description}: ${input.changeReason}` : ev.description, data: ev.data, createdById: ctx.user.id } });
    }
    await audit(ctx, { action: "UPDATE", entityType: "Employee", entityId: before.id, branchId: after.branchId, after: { events: events.map((e) => e.type), reason: input.changeReason } }, tx);
  });
  return { id: before.id };
}

export async function setEmployeeStatus(ctx: AuthContext, input: z.infer<typeof statusSchema>) {
  const e = await db.employee.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  if (e.status === "TERMINATED") throw new AppError("El empleado está dado de baja.");
  assertWriteScope(ctx, "hr:edit", e.branchId);
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { status: input.status } });
    await tx.employeeHistory.create({ data: { employeeId: e.id, type: "STATUS_CHANGE", effectiveDate: parseDateOnly(new Date().toISOString().slice(0, 10)), description: input.reason, data: { from: e.status, to: input.status }, createdById: ctx.user.id } });
    await audit(ctx, { action: "STATUS", entityType: "Employee", entityId: e.id, branchId: e.branchId, before: { status: e.status }, after: { status: input.status }, context: input.reason }, tx);
  });
}

export async function terminateEmployee(ctx: AuthContext, input: z.infer<typeof terminateSchema>) {
  const e = await db.employee.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { user: true, managedBranch: true } });
  if (!e) throw new NotFoundError();
  if (e.status === "TERMINATED") throw new AppError("El empleado ya está dado de baja.");
  authorize(ctx, "hr:terminate", e.branchId);
  const date = parseDateOnly(input.terminationDate);
  if (date < e.hireDate) throw new AppError("La fecha de terminación no puede ser anterior a la contratación.");
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { status: "TERMINATED", terminationDate: date, terminationReason: input.reason } });
    await tx.employeeHistory.create({ data: { employeeId: e.id, type: "TERMINATION", effectiveDate: date, description: input.reason, createdById: ctx.user.id } });
    if (e.managedBranch) await tx.branch.update({ where: { id: e.managedBranch.id }, data: { managerEmployeeId: null } });
    if (e.user) {
      await tx.user.update({ where: { id: e.user.id }, data: { status: "SUSPENDED" } });
      await tx.session.deleteMany({ where: { userId: e.user.id } });
    }
    await audit(ctx, { action: "TERMINATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, after: { terminationDate: input.terminationDate, userSuspended: !!e.user }, context: input.reason }, tx);
  });
}

export async function rehireEmployee(ctx: AuthContext, input: { id: string; hireDate: string; reason?: string }) {
  const e = await db.employee.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  if (e.status !== "TERMINATED") throw new AppError("Solo se puede recontratar a un empleado dado de baja.");
  assertWriteScope(ctx, "hr:create", e.branchId);
  const date = parseDateOnly(input.hireDate);
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { status: "ACTIVE", hireDate: date, terminationDate: null, terminationReason: null } });
    await tx.employeeHistory.create({ data: { employeeId: e.id, type: "REHIRE", effectiveDate: date, description: input.reason ?? "Recontratación", createdById: ctx.user.id } });
    await audit(ctx, { action: "REHIRE", entityType: "Employee", entityId: e.id, branchId: e.branchId }, tx);
  });
}

export async function addHistoryEvent(ctx: AuthContext, input: z.infer<typeof historyEventSchema>) {
  const e = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId }, include: { user: true } });
  if (!e) throw new NotFoundError();
  assertWriteScope(ctx, "hr:edit", e.branchId);
  await db.$transaction(async (tx) => {
    const h = await tx.employeeHistory.create({ data: { employeeId: e.id, type: input.type, effectiveDate: parseDateOnly(input.effectiveDate), description: input.description, createdById: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, after: { historyType: input.type, historyId: h.id }, context: "Evento de historial laboral" }, tx);
    if (input.type === "RECOGNITION" && e.user) await notify(ctx.orgId, [e.user.id], { type: "RECOGNITION", title: "Recibió un reconocimiento", link: `/rh/empleados/${e.id}`, entityType: "Employee", entityId: e.id }, tx);
  });
}

export async function addTraining(ctx: AuthContext, input: z.infer<typeof trainingSchema>) {
  const e = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  assertWriteScope(ctx, "hr:edit", e.branchId);
  await db.$transaction(async (tx) => {
    const t = await tx.employeeTraining.create({
      data: {
        employeeId: e.id, name: input.name, provider: input.provider, startedAt: input.startedAt ? parseDateOnly(input.startedAt) : null,
        completedAt: input.completedAt ? parseDateOnly(input.completedAt) : null, hours: input.hours, notes: input.notes, createdById: ctx.user.id,
      },
    });
    await tx.employeeHistory.create({ data: { employeeId: e.id, type: "TRAINING", effectiveDate: t.completedAt ?? t.startedAt ?? parseDateOnly(new Date().toISOString().slice(0, 10)), description: `Capacitación: ${t.name}`, data: { trainingId: t.id }, createdById: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, after: { training: t.name }, context: "Capacitación" }, tx);
  });
}

/** ¿Puede el usuario consultar el expediente? Devuelve también si es el propio. */
export function employeeAccess(ctx: AuthContext, e: { id: string; branchId: string }) {
  const isSelf = ctx.user.employeeId === e.id;
  if (can(ctx, "hr:view", e.branchId)) return { allowed: true, isSelf };
  if (isSelf && can(ctx, "hr:view_own")) return { allowed: true, isSelf };
  return { allowed: false, isSelf };
}
