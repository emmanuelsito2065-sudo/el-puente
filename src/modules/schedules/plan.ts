/** Consulta de la planeación de una sucursal en un rango de días (cuadrícula, cobertura y PDF). */
import { db } from "@/server/db";
import { type AuthContext, authorize, can } from "@/server/authz";
import { NotFoundError } from "@/server/errors";
import { getSetting } from "@/server/services/settings";
import { addDays } from "@/lib/dates";
import { dayCoverage, coverageAlerts, halfSummary, suggestions, type BranchHours, type CoverageRuleInput, type SlotCoverage, type WorkBlock } from "@/lib/coverage";
import { label } from "@/lib/labels";
import { fullName } from "@/lib/utils";
import { localBlock, templateBlocks } from "./grid";

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const WEEKDAYS_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const iso = (d: Date) => d.toISOString().slice(0, 10);

export type PlanCell =
  | { kind: "work"; label: string; detail: string; color: string; shiftId: string | null; covers: string | null }
  | { kind: "rest"; label: string; detail?: string; single: boolean }
  | { kind: "absence"; label: string; detail: string; requested: boolean };

export interface DayPlan {
  date: string;
  slots: SlotCoverage[];
  summary: ReturnType<typeof halfSummary>;
  alerts: ReturnType<typeof coverageAlerts>;
  suggestions: ReturnType<typeof suggestions>;
}

export async function branchPlan(ctx: AuthContext, branchId: string, start: Date, days: number) {
  authorize(ctx, "schedules:view", branchId);
  return loadBranchPlan(ctx, branchId, start, days);
}

/** Sin revisar permisos: solo para quien ya validó el acceso (p. ej. el PDF del propio colaborador). */
export async function loadBranchPlan(ctx: AuthContext, branchId: string, start: Date, days: number) {
  const branch = await db.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId } });
  if (!branch) throw new NotFoundError("Sucursal no encontrada.");
  const end = addDays(start, days - 1);
  const tz = await getSetting(ctx.orgId, "general.timezone", branchId);
  const [employees, rulesDb, shifts] = await Promise.all([
    db.employee.findMany({ where: { organizationId: ctx.orgId, branchId, status: { in: ["ACTIVE", "ON_LEAVE"] } }, include: { position: true }, orderBy: [{ position: { sortOrder: "asc" } }, { firstName: "asc" }] }),
    db.coverageRule.findMany({ where: { organizationId: ctx.orgId, branchId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.shift.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, OR: [{ branchId }, { branchId: null }] }, orderBy: [{ startTime: "asc" }] }),
  ]);
  const ids = employees.map((e) => e.id);
  const [assignments, daysOff] = await Promise.all([
    db.shiftAssignment.findMany({ where: { employeeId: { in: ids }, branchId, status: "SCHEDULED", date: { gte: start, lte: end } }, include: { shift: true }, orderBy: { startAt: "asc" } }),
    db.dayOff.findMany({ where: { employeeId: { in: ids }, status: { in: ["APPROVED", "REQUESTED"] }, startDate: { lte: end }, endDate: { gte: start } } }),
  ]);
  const nameOf = new Map(employees.map((e) => [e.id, fullName(e)]));
  const dates = Array.from({ length: days }, (_, i) => iso(addDays(start, i)));
  const hours: BranchHours = { openTime: branch.openTime, closeTime: branch.closeTime, middayTime: branch.middayTime, minStaff: branch.minStaff };
  const rules: CoverageRuleInput[] = rulesDb.map((r) => ({ id: r.id, name: r.name, positionIds: r.positionIds, minMorning: r.minMorning, minAfternoon: r.minAfternoon }));

  const cells = new Map<string, PlanCell>();
  const minutes = new Map<string, number>();
  const cellMinutes = new Map<string, number>();
  const blocksByDay = new Map<string, WorkBlock[]>();
  // Turnos (un turno partido son dos registros con el mismo groupId → una sola celda).
  const byCell = new Map<string, typeof assignments>();
  for (const a of assignments) {
    const k = `${a.employeeId}:${iso(a.date)}`;
    byCell.set(k, [...(byCell.get(k) ?? []), a]);
    const b = localBlock(a, tz);
    const emp = employees.find((e) => e.id === a.employeeId);
    blocksByDay.set(iso(a.date), [...(blocksByDay.get(iso(a.date)) ?? []), { employeeId: a.employeeId, positionId: emp?.positionId ?? null, start: b.start, end: b.end }]);
    const net = Math.round((a.endAt.getTime() - a.startAt.getTime()) / 60000) - (byCell.get(k)!.length > 1 ? 0 : a.shift?.breakMinutes ?? 0);
    minutes.set(a.employeeId, (minutes.get(a.employeeId) ?? 0) + net);
    cellMinutes.set(k, (cellMinutes.get(k) ?? 0) + net);
  }
  for (const [k, list] of byCell) {
    const first = list[0]!;
    const labelTimes = list.map((a) => localBlock(a, tz).label).join(" y ");
    const covers = list.find((a) => a.coversEmployeeId)?.coversEmployeeId ?? null;
    cells.set(k, {
      kind: "work", label: labelTimes,
      detail: [first.shift?.name ?? "Personalizado", covers ? `cubre a ${nameOf.get(covers) ?? "otra persona"}` : null].filter(Boolean).join(" · "),
      color: first.shift?.color ?? "#2563EB", shiftId: first.shiftId, covers,
    });
  }
  for (const o of daysOff) {
    for (const d of dates) {
      if (iso(o.startDate) > d || iso(o.endDate) < d) continue;
      const k = `${o.employeeId}:${d}`;
      if (o.type === "REST" && o.status === "APPROVED") { if (!cells.has(k)) cells.set(k, { kind: "rest", label: "Descanso", single: o.startDate.getTime() === o.endDate.getTime() }); continue; }
      cells.set(k, { kind: "absence", label: label("DayOffType", o.type), detail: o.status === "REQUESTED" ? "Solicitado, falta aprobar" : `${iso(o.startDate)} a ${iso(o.endDate)}`, requested: o.status === "REQUESTED" });
    }
  }

  const dayPlans: DayPlan[] = dates.map((d) => {
    const slots = dayCoverage(hours, rules, blocksByDay.get(d) ?? []);
    const free = employees.filter((e) => !cells.has(`${e.id}:${d}`)).map((e) => ({ id: e.id, name: fullName(e), positionId: e.positionId }));
    return { date: d, slots, summary: halfSummary(hours, slots), alerts: coverageAlerts(slots), suggestions: suggestions(slots, rules, free, slots.some((s) => s.total < Math.max(1, hours.minStaff))) };
  });

  return {
    tz,
    branch: { id: branch.id, name: branch.name.replace("Dulcería y Abarrotes El Puente — ", ""), ...hours },
    dates,
    employees: employees.map((e) => ({ id: e.id, name: fullName(e), position: e.position?.title ?? null, positionId: e.positionId })),
    cells: Object.fromEntries(cells),
    /** Minutos netos (sin la comida) de cada celda «persona:fecha». */
    cellMinutes: Object.fromEntries(cellMinutes),
    hours: Object.fromEntries([...minutes].map(([k, v]) => [k, Math.round((v / 60) * 10) / 10])),
    days: dayPlans,
    rules,
    shifts: shifts.map((s) => ({ id: s.id, name: s.name, kind: s.kind, color: s.color, times: templateBlocks(s).map((b) => `${b.start}–${b.end}`).join(" y "), corporate: !s.branchId })),
  };
}

export type BranchPlan = Awaited<ReturnType<typeof loadBranchPlan>>;

/** Lunes de la semana de una fecha AAAA-MM-DD (o de hoy). */
export function mondayOfDate(s?: string | null) {
  const d = s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return addDays(d, -((d.getUTCDay() + 6) % 7));
}

/** «Lun 14» */
export function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS_SHORT[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()}`;
}

/**
 * Sucursal a planear: la elegida arriba (sucursal activa) o la de `?sucursal=`.
 * Los horarios siempre se ven de UNA sucursal a la vez, para no mezclar información.
 */
export async function resolvePlanBranch(ctx: AuthContext, param?: string | null) {
  const id = ctx.activeBranchId ?? param ?? null;
  if (!id || !can(ctx, "schedules:view", id)) return null;
  const b = await db.branch.findFirst({ where: { id, organizationId: ctx.orgId, archivedAt: null }, select: { id: true } });
  return b?.id ?? null;
}
