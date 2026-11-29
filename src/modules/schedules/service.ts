/**
 * Horarios y planificación laboral. Cada sucursal puede tener turnos propios o corporativos;
 * las reglas (descanso mínimo, horas semanales) son parámetros heredables por sucursal.
 * No es un sistema de nómina.
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, can, authorize } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { getSetting } from "@/server/services/settings";
import { notify, usersWithPermission } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { parseDateOnly, addDays } from "@/lib/dates";
import { shiftInterval, evaluateShift, type ConflictReport } from "@/lib/schedules";
import { label } from "@/lib/labels";
import type { shiftSchema, assignmentSchema, bulkAssignSchema, dayOffSchema, decideDayOffSchema, cancelAssignmentSchema } from "./schemas";

export async function saveShift(ctx: AuthContext, input: z.infer<typeof shiftSchema>) {
  const branchId = parseBranchField(input.branchId);
  const data = { name: input.name, branchId, startTime: input.startTime, endTime: input.endTime, breakMinutes: input.breakMinutes, color: input.color };
  if (input.id) {
    const s = await db.shift.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!s) throw new NotFoundError();
    assertWriteScope(ctx, "schedules:edit", s.branchId);
  } else assertWriteScope(ctx, "schedules:create", branchId);
  return db.$transaction(async (tx) => {
    const s = input.id ? await tx.shift.update({ where: { id: input.id }, data }) : await tx.shift.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Shift", entityId: s.id, branchId, after: data }, tx);
    return { id: s.id };
  });
}

async function rulesFor(orgId: string, branchId: string) {
  const [tz, minRestHours, maxWeeklyHours] = await Promise.all([
    getSetting(orgId, "general.timezone", branchId), getSetting(orgId, "schedules.minRestHours", branchId), getSetting(orgId, "schedules.maxWeeklyHours", branchId),
  ]);
  return { tz, minRestHours, maxWeeklyHours };
}

async function conflictsFor(employeeId: string, interval: { id?: string; start: Date; end: Date; breakMinutes: number }, rules: { minRestHours: number; maxWeeklyHours: number }): Promise<ConflictReport> {
  const from = addDays(interval.start, -8);
  const to = addDays(interval.end, 8);
  const [existing, daysOff] = await Promise.all([
    db.shiftAssignment.findMany({ where: { employeeId, status: "SCHEDULED", startAt: { lt: to }, endAt: { gt: from } }, include: { shift: true } }),
    db.dayOff.findMany({ where: { employeeId, status: "APPROVED", startDate: { lte: to }, endDate: { gte: from } } }),
  ]);
  return evaluateShift(
    interval,
    existing.map((e) => ({ id: e.id, start: e.startAt, end: e.endAt, breakMinutes: e.shift?.breakMinutes ?? 0 })),
    daysOff.map((d) => ({ start: d.startDate, end: addDays(d.endDate, 1), label: label("DayOffType", d.type).toLowerCase() })),
    rules,
  );
}

export async function saveAssignment(ctx: AuthContext, input: z.infer<typeof assignmentSchema>) {
  const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new AppError("Empleado inválido.");
  if (emp.status === "TERMINATED") throw new AppError("El empleado está dado de baja.");
  assertWriteScope(ctx, input.id ? "schedules:edit" : "schedules:create", emp.branchId);
  const rules = await rulesFor(ctx.orgId, emp.branchId);
  let startTime = input.startTime ?? "";
  let endTime = input.endTime ?? "";
  let breakMinutes = Number(input.breakMinutes || 0);
  if (input.shiftId) {
    const s = await db.shift.findFirst({ where: { id: input.shiftId, organizationId: ctx.orgId, archivedAt: null } });
    if (!s) throw new AppError("Turno inválido.");
    if (s.branchId && s.branchId !== emp.branchId) throw new AppError("Ese turno pertenece a otra sucursal.");
    startTime = s.startTime;
    endTime = s.endTime;
    breakMinutes = s.breakMinutes;
  }
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) throw new AppError("Seleccione un turno o indique hora de inicio y fin.", 400, { startTime: ["Requerida"] });
  const iv = shiftInterval(input.date, startTime, endTime, rules.tz);
  const report = await conflictsFor(emp.id, { id: input.id, ...iv, breakMinutes }, rules);
  if (report.errors.length) throw new AppError(`Conflicto de horario: ${report.errors.join(" ")}`);
  const id = await db.$transaction(async (tx) => {
    const data = { employeeId: emp.id, branchId: emp.branchId, shiftId: input.shiftId, date: parseDateOnly(input.date), startAt: iv.start, endAt: iv.end, isSupervisor: input.isSupervisor, notes: input.notes };
    const before = input.id ? await tx.shiftAssignment.findUnique({ where: { id: input.id } }) : null;
    const a = input.id ? await tx.shiftAssignment.update({ where: { id: input.id }, data }) : await tx.shiftAssignment.create({ data: { ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "ShiftAssignment", entityId: a.id, branchId: emp.branchId, before: before ? { startAt: before.startAt, endAt: before.endAt } : undefined, after: { employeeId: emp.id, startAt: iv.start, endAt: iv.end, warnings: report.warnings } }, tx);
    return a.id;
  });
  return { id, warnings: report.warnings };
}

export async function bulkAssign(ctx: AuthContext, input: z.infer<typeof bulkAssignSchema>) {
  const from = parseDateOnly(input.from);
  const to = parseDateOnly(input.to);
  if (to < from) throw new AppError("El rango de fechas es inválido.");
  if ((to.getTime() - from.getTime()) / 86400000 > 62) throw new AppError("El rango máximo es de 62 días.");
  const days = new Set(input.weekdays.map(Number));
  let created = 0;
  const skipped: string[] = [];
  for (const employeeId of input.employeeIds) {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!days.has(d.getUTCDay())) continue;
      try {
        await saveAssignment(ctx, { employeeId, date: d.toISOString().slice(0, 10), shiftId: input.shiftId, isSupervisor: false, notes: null, startTime: null, endTime: null, breakMinutes: null });
        created++;
      } catch (e) {
        skipped.push(`${d.toISOString().slice(0, 10)}: ${(e as Error).message}`);
      }
    }
  }
  return { created, skipped: skipped.slice(0, 20), skippedCount: skipped.length };
}

export async function cancelAssignment(ctx: AuthContext, input: z.infer<typeof cancelAssignmentSchema>) {
  const a = await db.shiftAssignment.findFirst({ where: { id: input.id, employee: { organizationId: ctx.orgId } } });
  if (!a) throw new NotFoundError();
  assertWriteScope(ctx, "schedules:edit", a.branchId);
  await db.$transaction(async (tx) => {
    await tx.shiftAssignment.update({ where: { id: a.id }, data: { status: "CANCELLED" } });
    await audit(ctx, { action: "CANCEL", entityType: "ShiftAssignment", entityId: a.id, branchId: a.branchId, context: input.reason }, tx);
  });
}

export async function requestDayOff(ctx: AuthContext, input: z.infer<typeof dayOffSchema>) {
  const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new AppError("Empleado inválido.");
  const isSelf = ctx.user.employeeId === emp.id;
  if (!isSelf && !can(ctx, "schedules:create", emp.branchId)) throw new ForbiddenError();
  if (isSelf && !can(ctx, "schedules:view_own") && !can(ctx, "schedules:create", emp.branchId)) throw new ForbiddenError();
  const start = parseDateOnly(input.startDate);
  const end = parseDateOnly(input.endDate);
  if (end < start) throw new AppError("La fecha final debe ser posterior a la inicial.");
  const d = await db.$transaction(async (tx) => {
    const r = await tx.dayOff.create({ data: { employeeId: emp.id, startDate: start, endDate: end, type: input.type, notes: input.notes, requestedById: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "DayOff", entityId: r.id, branchId: emp.branchId, after: { type: r.type, start: input.startDate, end: input.endDate } }, tx);
    return r;
  });
  const approvers = (await usersWithPermission(ctx.orgId, "schedules:approve", emp.branchId)).filter((u) => u !== ctx.user.id);
  await notify(ctx.orgId, approvers, { type: "DAYOFF_REQUEST", title: `Solicitud de ${label("DayOffType", input.type).toLowerCase()}`, body: `${emp.firstName} ${emp.lastName}: ${input.startDate} a ${input.endDate}`, link: "/horarios/ausencias", entityType: "DayOff", entityId: d.id });
  return { id: d.id };
}

export async function decideDayOff(ctx: AuthContext, input: z.infer<typeof decideDayOffSchema>) {
  const d = await db.dayOff.findFirst({ where: { id: input.id, employee: { organizationId: ctx.orgId } }, include: { employee: { include: { user: true } } } });
  if (!d) throw new NotFoundError();
  authorize(ctx, "schedules:approve", d.employee.branchId);
  if (d.status !== "REQUESTED") throw new AppError("La solicitud ya fue resuelta.");
  if (d.requestedById === ctx.user.id || ctx.user.employeeId === d.employeeId) throw new ForbiddenError("No puede aprobar una solicitud que usted generó o que le corresponde.");
  await db.$transaction(async (tx) => {
    await tx.dayOff.update({ where: { id: d.id }, data: { status: input.status, approvedById: ctx.user.id, decidedAt: new Date() } });
    await audit(ctx, { action: input.status === "APPROVED" ? "APPROVE" : "REJECT", entityType: "DayOff", entityId: d.id, branchId: d.employee.branchId, context: input.reason }, tx);
    await notify(ctx.orgId, [d.employee.user?.id, d.requestedById], { type: "DAYOFF_DECISION", title: `Su solicitud de ausencia fue ${input.status === "APPROVED" ? "aprobada" : "rechazada"}`, link: "/horarios/ausencias" }, tx);
  });
}
