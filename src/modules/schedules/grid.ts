/**
 * Planeación por cuadrícula (persona × día). Todo se hace dentro de UNA sucursal: los turnos,
 * descansos y reglas de cobertura nunca se mezclan entre sucursales.
 *  - setCell: un clic pone un turno (corrido, partido o de apoyo), un descanso, o deja el día vacío.
 *  - copyWeek / planMonth: llenan solo los días vacíos; nunca sobrescriben lo ya planeado.
 * Los turnos quitados quedan CANCELADOS (se conservan para el historial).
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { getSetting } from "@/server/services/settings";
import { parseDateOnly, addDays, localDateString, localTimeString } from "@/lib/dates";
import { shiftInterval, evaluateShift } from "@/lib/schedules";
import { DEFAULT_CLOSE, DEFAULT_MIDDAY, DEFAULT_OPEN, toHHMM, toMin } from "@/lib/coverage";
import { label } from "@/lib/labels";
import type { cellSchema, copyWeekSchema, planMonthSchema, branchHoursSchema, coverageRuleSchema, shiftTemplateSchema, branchOnlySchema, ruleIdSchema } from "./schemas";

type Tx = Prisma.TransactionClient;
const iso = (d: Date) => d.toISOString().slice(0, 10);

async function branchOf(ctx: AuthContext, branchId: string) {
  const b = await db.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId, archivedAt: null } });
  if (!b) throw new NotFoundError("Sucursal no encontrada.");
  return b;
}

async function rules(orgId: string, branchId: string) {
  const [tz, minRestHours, maxWeeklyHours] = await Promise.all([
    getSetting(orgId, "general.timezone", branchId), getSetting(orgId, "schedules.minRestHours", branchId), getSetting(orgId, "schedules.maxWeeklyHours", branchId),
  ]);
  return { tz, minRestHours, maxWeeklyHours };
}

/** Bloques (inicio-fin locales) de una plantilla. */
export function templateBlocks(s: { kind: string; startTime: string; endTime: string; secondStartTime: string | null; secondEndTime: string | null }) {
  const out = [{ start: s.startTime, end: s.endTime }];
  if (s.kind === "SPLIT" && s.secondStartTime && s.secondEndTime) out.push({ start: s.secondStartTime, end: s.secondEndTime });
  return out;
}

/** Pone en un día los bloques de una plantilla (sin revisar si el día estaba vacío). */
async function placeShift(
  ctx: AuthContext, tx: Tx,
  emp: { id: string; branchId: string },
  date: string,
  shift: { id: string; kind: string; startTime: string; endTime: string; secondStartTime: string | null; secondEndTime: string | null; breakMinutes: number; name: string },
  r: { tz: string; minRestHours: number; maxWeeklyHours: number },
  coversEmployeeId: string | null,
) {
  const blocks = templateBlocks(shift).map((b) => shiftInterval(date, b.start, b.end, r.tz));
  const from = addDays(blocks[0]!.start, -8);
  const to = addDays(blocks.at(-1)!.end, 8);
  const [existing, daysOff] = await Promise.all([
    tx.shiftAssignment.findMany({ where: { employeeId: emp.id, status: "SCHEDULED", startAt: { lt: to }, endAt: { gt: from } }, include: { shift: true } }),
    tx.dayOff.findMany({ where: { employeeId: emp.id, status: "APPROVED", startDate: { lte: to }, endDate: { gte: from } } }),
  ]);
  const warnings: string[] = [];
  const placed = existing.map((e) => ({ id: e.id, start: e.startAt, end: e.endAt, breakMinutes: e.shift?.breakMinutes ?? 0 }));
  const offs = daysOff.map((d) => ({ start: d.startDate, end: addDays(d.endDate, 1), label: label("DayOffType", d.type).toLowerCase() }));
  for (const [i, b] of blocks.entries()) {
    const rep = evaluateShift({ ...b, breakMinutes: i === 0 ? shift.breakMinutes : 0 }, placed, offs, { minRestHours: i === 0 ? r.minRestHours : 0, maxWeeklyHours: r.maxWeeklyHours });
    if (rep.errors.length) throw new AppError(rep.errors.some((e) => e.includes("traslapa")) ? "Ese turno choca con otro turno de la misma persona (revise el día anterior o el siguiente)." : rep.errors.join(" "));
    warnings.push(...rep.warnings.filter((w) => !w.startsWith("Descanso de") || i === 0));
    placed.push({ id: `new${i}`, ...b, breakMinutes: 0 });
  }
  const groupId = blocks.length > 1 ? `g_${emp.id}_${date}` : null;
  for (const b of blocks) {
    await tx.shiftAssignment.create({ data: { employeeId: emp.id, branchId: emp.branchId, shiftId: shift.id, date: parseDateOnly(date), startAt: b.start, endAt: b.end, groupId, coversEmployeeId, createdById: ctx.user.id } });
  }
  return [...new Set(warnings)];
}

async function loadShift(ctx: AuthContext, shiftId: string, branchId: string) {
  const s = await db.shift.findFirst({ where: { id: shiftId, organizationId: ctx.orgId, archivedAt: null } });
  if (!s) throw new AppError("Plantilla de turno no encontrada.");
  if (s.branchId && s.branchId !== branchId) throw new AppError("Esa plantilla es de otra sucursal.");
  return s;
}

/** Un clic en la cuadrícula. */
export async function setCell(ctx: AuthContext, input: z.infer<typeof cellSchema>) {
  const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new NotFoundError("Persona no encontrada.");
  if (emp.status === "TERMINATED") throw new AppError("Esta persona ya fue dada de baja.");
  assertWriteScope(ctx, "schedules:edit", emp.branchId);
  const r = await rules(ctx.orgId, emp.branchId);
  const day = parseDateOnly(input.date);
  const shift = input.op === "SHIFT" ? await loadShift(ctx, input.shiftId ?? "", emp.branchId) : null;
  if (input.op === "SHIFT" && !input.shiftId) throw new AppError("Elija una plantilla de turno.");
  let covers: string | null = null;
  if (shift?.kind === "SUPPORT" && input.coversEmployeeId) {
    const c = await db.employee.findFirst({ where: { id: input.coversEmployeeId, organizationId: ctx.orgId, branchId: emp.branchId } });
    if (!c) throw new AppError("La persona a cubrir debe ser de la misma sucursal.");
    covers = c.id;
  }

  return db.$transaction(async (tx) => {
    const offs = await tx.dayOff.findMany({ where: { employeeId: emp.id, status: { in: ["APPROVED", "REQUESTED"] }, startDate: { lte: day }, endDate: { gte: day } } });
    const blocking = offs.find((o) => o.type !== "REST" || o.startDate.getTime() !== o.endDate.getTime());
    if (blocking) throw new AppError(`Este día tiene ${label("DayOffType", blocking.type).toLowerCase()} registrado (${iso(blocking.startDate)} a ${iso(blocking.endDate)}). Cámbielo en «Ausencias».`);

    // Lo que hay hoy en la celda: se cancela (turnos) o se quita (descanso de un día).
    const today = await tx.shiftAssignment.findMany({ where: { employeeId: emp.id, status: "SCHEDULED", date: day } });
    if (today.length) await tx.shiftAssignment.updateMany({ where: { id: { in: today.map((a) => a.id) } }, data: { status: "CANCELLED" } });
    if (offs.length) await tx.dayOff.deleteMany({ where: { id: { in: offs.map((o) => o.id) } } });

    let warnings: string[] = [];
    if (input.op === "SHIFT" && shift) warnings = await placeShift(ctx, tx, emp, input.date, shift, r, covers);
    if (input.op === "REST") await tx.dayOff.create({ data: { employeeId: emp.id, startDate: day, endDate: day, type: "REST", status: "APPROVED", requestedById: ctx.user.id, approvedById: ctx.user.id, decidedAt: new Date(), notes: "Descanso planeado en la cuadrícula" } });

    await audit(ctx, {
      action: "UPDATE", entityType: "ScheduleCell", entityId: `${emp.id}:${input.date}`, branchId: emp.branchId,
      before: { turnos: today.length, descanso: offs.length > 0 },
      after: { persona: `${emp.firstName} ${emp.lastName}`, fecha: input.date, cambio: input.op === "SHIFT" ? shift!.name : input.op === "REST" ? "Descanso" : "Vacío", cubre: covers },
    }, tx);
    return { warnings };
  });
}

/** Copia la semana `from` (lunes) en la semana `to` (lunes), solo en días vacíos. */
export async function copyWeek(ctx: AuthContext, input: z.infer<typeof copyWeekSchema>) {
  const b = await branchOf(ctx, input.branchId);
  assertWriteScope(ctx, "schedules:edit", b.id);
  const from = parseDateOnly(input.from);
  const to = parseDateOnly(input.to);
  if (from.getTime() === to.getTime()) throw new AppError("Elija una semana distinta.");
  const pattern = await weekPattern(b.id, from);
  return fillDays(ctx, b.id, (empId, date) => {
    const offset = Math.round((date.getTime() - to.getTime()) / 86400000);
    return offset < 0 || offset > 6 ? null : pattern.get(empId)?.get(offset) ?? null;
  }, to, addDays(to, 6), `Copia de la semana del ${input.from}`);
}

type Pattern = { kind: "REST" } | { kind: "SHIFT"; shiftId: string; coversEmployeeId: string | null };

/** Lo planeado en una semana: persona → día (0 = lunes) → turno o descanso. */
async function weekPattern(branchId: string, monday: Date) {
  const sunday = addDays(monday, 6);
  const [asg, offs] = await Promise.all([
    db.shiftAssignment.findMany({ where: { branchId, status: "SCHEDULED", date: { gte: monday, lte: sunday }, shiftId: { not: null } }, orderBy: { startAt: "asc" } }),
    db.dayOff.findMany({ where: { employee: { branchId }, status: "APPROVED", type: "REST", startDate: { gte: monday, lte: sunday } } }),
  ]);
  const out = new Map<string, Map<number, Pattern>>();
  const put = (emp: string, d: number, p: Pattern) => { if (!out.has(emp)) out.set(emp, new Map()); if (!out.get(emp)!.has(d)) out.get(emp)!.set(d, p); };
  for (const a of asg) put(a.employeeId, Math.round((a.date.getTime() - monday.getTime()) / 86400000), { kind: "SHIFT", shiftId: a.shiftId!, coversEmployeeId: a.coversEmployeeId });
  for (const o of offs) if (o.startDate.getTime() === o.endDate.getTime()) put(o.employeeId, Math.round((o.startDate.getTime() - monday.getTime()) / 86400000), { kind: "REST" });
  return out;
}

/** Llena los días vacíos (sin turno ni ausencia) de las personas activas de la sucursal. */
async function fillDays(ctx: AuthContext, branchId: string, pick: (empId: string, date: Date) => Pattern | null, start: Date, end: Date, reason: string) {
  const r = await rules(ctx.orgId, branchId);
  const employees = await db.employee.findMany({ where: { organizationId: ctx.orgId, branchId, status: { in: ["ACTIVE", "ON_LEAVE"] } } });
  const [asg, offs] = await Promise.all([
    db.shiftAssignment.findMany({ where: { branchId, status: "SCHEDULED", date: { gte: start, lte: end } }, select: { employeeId: true, date: true } }),
    db.dayOff.findMany({ where: { employeeId: { in: employees.map((e) => e.id) }, status: { in: ["APPROVED", "REQUESTED"] }, startDate: { lte: end }, endDate: { gte: start } } }),
  ]);
  const busy = new Set(asg.map((a) => `${a.employeeId}:${iso(a.date)}`));
  const isOff = (e: string, d: Date) => offs.some((o) => o.employeeId === e && o.startDate <= d && o.endDate >= d);
  const shiftCache = new Map<string, Awaited<ReturnType<typeof loadShift>> | null>();
  let created = 0;
  const skipped: string[] = [];
  for (const e of employees) {
    for (let d = start; d <= end; d = addDays(d, 1)) {
      if (busy.has(`${e.id}:${iso(d)}`) || isOff(e.id, d)) continue;
      const p = pick(e.id, d);
      if (!p) continue;
      try {
        if (p.kind === "REST") {
          await db.dayOff.create({ data: { employeeId: e.id, startDate: d, endDate: d, type: "REST", status: "APPROVED", requestedById: ctx.user.id, approvedById: ctx.user.id, decidedAt: new Date(), notes: reason } });
        } else {
          if (!shiftCache.has(p.shiftId)) shiftCache.set(p.shiftId, await loadShift(ctx, p.shiftId, branchId).catch(() => null));
          const s = shiftCache.get(p.shiftId);
          if (!s) continue;
          await db.$transaction((tx) => placeShift(ctx, tx, e, iso(d), s, r, p.coversEmployeeId));
        }
        created++;
      } catch (err) {
        skipped.push(`${e.firstName} ${e.lastName} ${iso(d)}: ${(err as Error).message}`);
      }
    }
  }
  await audit(ctx, { action: "CREATE", entityType: "ScheduleCell", entityId: `${branchId}:${iso(start)}`, branchId, context: reason, after: { creados: created, omitidos: skipped.length } });
  return { created, skipped: skipped.slice(0, 10), skippedCount: skipped.length };
}

/**
 * Llena los días vacíos del mes repitiendo una semana base. Con «rotar», cada semana las personas
 * del mismo puesto intercambian su turno (la que estaba en la mañana pasa a la tarde, etc.).
 */
export async function planMonth(ctx: AuthContext, input: z.infer<typeof planMonthSchema>) {
  const b = await branchOf(ctx, input.branchId);
  assertWriteScope(ctx, "schedules:edit", b.id);
  const base = parseDateOnly(input.baseWeek);
  const [y, m] = input.month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  const today = parseDateOnly(new Date().toISOString().slice(0, 10));
  const start = first < today ? today : first;
  if (start > last) throw new AppError("Ese mes ya pasó.");
  const pattern = await weekPattern(b.id, base);
  if (!pattern.size) throw new AppError("La semana base está vacía. Planee primero una semana y luego úsela como modelo.");
  const employees = await db.employee.findMany({ where: { organizationId: ctx.orgId, branchId: b.id, status: { in: ["ACTIVE", "ON_LEAVE"] } }, orderBy: { firstName: "asc" } });
  // Grupos para rotar: personas del mismo puesto que tienen semana modelo.
  const groups = new Map<string, string[]>();
  for (const e of employees) if (pattern.has(e.id)) { const k = e.positionId ?? "_"; groups.set(k, [...(groups.get(k) ?? []), e.id]); }
  const posOf = new Map(employees.map((e) => [e.id, e.positionId ?? "_"]));
  const r = await fillDays(ctx, b.id, (empId, date) => {
    const weeks = Math.floor((date.getTime() - base.getTime()) / (7 * 86400000));
    const weekday = (date.getUTCDay() + 6) % 7;
    let source = empId;
    if (input.rotate) {
      const g = groups.get(posOf.get(empId) ?? "_") ?? [];
      const i = g.indexOf(empId);
      if (i >= 0 && g.length > 1) source = g[(((i + weeks) % g.length) + g.length) % g.length]!;
    }
    const p = pattern.get(source)?.get(weekday) ?? null;
    if (p?.kind === "SHIFT" && p.coversEmployeeId && source !== empId) return { ...p, coversEmployeeId: null };
    return p;
  }, start, last, `Plan del mes ${input.month}${input.rotate ? " (rotando turnos)" : ""}`);
  return r;
}

// ------------------------------------------------------------------ Plantillas y configuración

export async function saveShiftTemplate(ctx: AuthContext, input: z.infer<typeof shiftTemplateSchema>) {
  const branchId = input.branchId === "CORPORATE" ? null : input.branchId;
  if (branchId) await branchOf(ctx, branchId);
  if (input.kind === "SPLIT") {
    if (!input.secondStartTime || !input.secondEndTime) throw new AppError("Un turno partido necesita el segundo bloque.", 400, { secondStartTime: ["Requerido"] });
    if (toMin(input.secondStartTime) <= toMin(input.endTime)) throw new AppError("El segundo bloque debe empezar después de que termina el primero.", 400, { secondStartTime: ["Después del primer bloque"] });
  }
  const data = {
    name: input.name, branchId, kind: input.kind, startTime: input.startTime, endTime: input.endTime,
    secondStartTime: input.kind === "SPLIT" ? input.secondStartTime : null, secondEndTime: input.kind === "SPLIT" ? input.secondEndTime : null,
    breakMinutes: input.breakMinutes, color: input.color,
  };
  if (input.id) {
    const s = await db.shift.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!s) throw new NotFoundError();
    assertWriteScope(ctx, "schedules:edit", s.branchId);
    if (s.branchId !== branchId) assertWriteScope(ctx, "schedules:edit", branchId);
  } else assertWriteScope(ctx, "schedules:create", branchId);
  return db.$transaction(async (tx) => {
    const before = input.id ? await tx.shift.findUnique({ where: { id: input.id } }) : null;
    const s = input.id ? await tx.shift.update({ where: { id: input.id }, data }) : await tx.shift.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Shift", entityId: s.id, branchId, before: before ?? undefined, after: data }, tx);
    return { id: s.id };
  });
}

export async function archiveShiftTemplate(ctx: AuthContext, input: z.infer<typeof ruleIdSchema>) {
  const s = await db.shift.findFirst({ where: { id: input.id, organizationId: ctx.orgId, archivedAt: null } });
  if (!s) throw new NotFoundError();
  assertWriteScope(ctx, "schedules:edit", s.branchId);
  await db.$transaction(async (tx) => {
    await tx.shift.update({ where: { id: s.id }, data: { archivedAt: new Date() } });
    await audit(ctx, { action: "ARCHIVE", entityType: "Shift", entityId: s.id, branchId: s.branchId }, tx);
  });
}

/** Crea plantillas a partir del horario de la tienda (solo las que falten). */
export async function createSuggestedShifts(ctx: AuthContext, input: z.infer<typeof branchOnlySchema>) {
  const b = await branchOf(ctx, input.branchId);
  assertWriteScope(ctx, "schedules:create", b.id);
  const open = toMin(b.openTime || DEFAULT_OPEN);
  let close = toMin(b.closeTime || DEFAULT_CLOSE);
  if (close <= open) close += 1440;
  const mid = toMin(b.middayTime || DEFAULT_MIDDAY);
  const len = Math.min(8 * 60, close - open);
  const T = toHHMM;
  const suggested = [
    { name: "Mañana", kind: "NORMAL", startTime: T(open), endTime: T(open + len), color: "#2563EB", breakMinutes: 30 },
    { name: "Tarde", kind: "NORMAL", startTime: T(close - len), endTime: T(close), color: "#7C3AED", breakMinutes: 30 },
    { name: "Partido", kind: "SPLIT", startTime: T(open), endTime: T(open + 4 * 60), secondStartTime: T(close - 4 * 60), secondEndTime: T(close), color: "#0F766E", breakMinutes: 0 },
    { name: "Apoyo", kind: "SUPPORT", startTime: T(Math.max(open, mid - 4 * 60)), endTime: T(Math.min(close, mid + 4 * 60)), color: "#B45309", breakMinutes: 30 },
  ].filter((s) => s.kind !== "SPLIT" || toMin(s.secondStartTime!) > toMin(s.endTime));
  const existing = await db.shift.findMany({ where: { organizationId: ctx.orgId, branchId: b.id, archivedAt: null }, select: { name: true } });
  const have = new Set(existing.map((e) => e.name.toLowerCase()));
  const toCreate = suggested.filter((s) => !have.has(s.name.toLowerCase()));
  await db.$transaction(async (tx) => {
    for (const s of toCreate) {
      const c = await tx.shift.create({ data: { organizationId: ctx.orgId, branchId: b.id, ...s } });
      await audit(ctx, { action: "CREATE", entityType: "Shift", entityId: c.id, branchId: b.id, context: "Plantilla sugerida", after: s }, tx);
    }
  });
  return { created: toCreate.length };
}

export async function saveBranchHours(ctx: AuthContext, input: z.infer<typeof branchHoursSchema>) {
  const b = await branchOf(ctx, input.branchId);
  assertWriteScope(ctx, "schedules:edit", b.id);
  const open = toMin(input.openTime);
  const close = toMin(input.closeTime);
  const mid = toMin(input.middayTime);
  if (close > open && (mid <= open || mid >= close)) throw new AppError("La hora que divide mañana y tarde debe estar entre la apertura y el cierre.", 400, { middayTime: ["Entre apertura y cierre"] });
  const data = { openTime: input.openTime, closeTime: input.closeTime, middayTime: input.middayTime, minStaff: input.minStaff };
  await db.$transaction(async (tx) => {
    await tx.branch.update({ where: { id: b.id }, data });
    await audit(ctx, { action: "UPDATE", entityType: "BranchHours", entityId: b.id, branchId: b.id, before: { openTime: b.openTime, closeTime: b.closeTime, middayTime: b.middayTime, minStaff: b.minStaff }, after: data }, tx);
  });
}

export async function saveCoverageRule(ctx: AuthContext, input: z.infer<typeof coverageRuleSchema>) {
  const b = await branchOf(ctx, input.branchId);
  assertWriteScope(ctx, "schedules:edit", b.id);
  const positions = await db.position.findMany({ where: { id: { in: input.positionIds }, organizationId: ctx.orgId, archivedAt: null, OR: [{ branchId: null }, { branchId: b.id }] }, select: { id: true } });
  if (positions.length !== new Set(input.positionIds).size) throw new AppError("Algún puesto no pertenece a esta sucursal.");
  const data = { name: input.name, positionIds: [...new Set(input.positionIds)], minMorning: input.minMorning, minAfternoon: input.minAfternoon };
  if (input.id) {
    const r = await db.coverageRule.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!r) throw new NotFoundError();
    if (r.branchId !== b.id) throw new AppError("La regla es de otra sucursal.");
  }
  return db.$transaction(async (tx) => {
    const r = input.id ? await tx.coverageRule.update({ where: { id: input.id }, data }) : await tx.coverageRule.create({ data: { organizationId: ctx.orgId, branchId: b.id, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "CoverageRule", entityId: r.id, branchId: b.id, after: data }, tx);
    return { id: r.id };
  });
}

export async function deleteCoverageRule(ctx: AuthContext, input: z.infer<typeof ruleIdSchema>) {
  const r = await db.coverageRule.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!r) throw new NotFoundError();
  assertWriteScope(ctx, "schedules:edit", r.branchId);
  await db.$transaction(async (tx) => {
    await tx.coverageRule.delete({ where: { id: r.id } });
    await audit(ctx, { action: "DELETE", entityType: "CoverageRule", entityId: r.id, branchId: r.branchId, before: { name: r.name, minMorning: r.minMorning, minAfternoon: r.minAfternoon } }, tx);
  });
}

/** Utilidad para consultas: hora local y día de un turno. */
export function localBlock(a: { startAt: Date; endAt: Date }, tz: string) {
  const date = localDateString(a.startAt, tz);
  const start = toMin(localTimeString(a.startAt, tz));
  const minutes = Math.round((a.endAt.getTime() - a.startAt.getTime()) / 60000);
  return { date, start, end: Math.min(1440, start + minutes), label: `${localTimeString(a.startAt, tz)}–${localTimeString(a.endAt, tz)}` };
}
