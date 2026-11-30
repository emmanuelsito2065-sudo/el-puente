/**
 * Calendario unificado. Los eventos se derivan EN TIEMPO DE CONSULTA de sus registros de origen
 * (tareas, reuniones, entrevistas, mantenimiento, vencimientos de cuentas, cierres, ausencias,
 * capacitaciones, fechas comerciales) sin duplicarlos; cada evento enlaza a su registro original.
 * Solo se incluyen fuentes para las que el usuario tiene permiso, dentro de su ámbito.
 */
import { db } from "@/server/db";
import { type AuthContext, can, branchScope } from "@/server/authz";
import { taskVisibility } from "./service";
import { addDays } from "@/lib/dates";
import { formatMXN, dec } from "@/lib/money";

export interface FeedEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay?: boolean;
  color: string;
  url: string;
  extendedProps: { source: string; category: string };
}

function expand(e: { startsAt: Date; endsAt: Date; recurrence: string; recurrenceUntil: Date | null }, from: Date, to: Date) {
  const dur = e.endsAt.getTime() - e.startsAt.getTime();
  const out: { start: Date; end: Date }[] = [];
  if (e.recurrence === "NONE") return e.startsAt < to && e.endsAt >= from ? [{ start: e.startsAt, end: e.endsAt }] : [];
  const until = e.recurrenceUntil ? addDays(e.recurrenceUntil, 1) : to;
  let cur = new Date(e.startsAt);
  for (let i = 0; i < 1000 && cur < to && cur < until; i++) {
    if (cur.getTime() + dur >= from.getTime()) out.push({ start: new Date(cur), end: new Date(cur.getTime() + dur) });
    const n = new Date(cur);
    if (e.recurrence === "DAILY") n.setUTCDate(n.getUTCDate() + 1);
    else if (e.recurrence === "WEEKLY") n.setUTCDate(n.getUTCDate() + 7);
    else if (e.recurrence === "MONTHLY") n.setUTCMonth(n.getUTCMonth() + 1);
    else n.setUTCFullYear(n.getUTCFullYear() + 1);
    cur = n;
  }
  return out;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

export async function calendarFeed(ctx: AuthContext, from: Date, to: Date, sources?: string[]): Promise<FeedEvent[]> {
  const want = (s: string) => !sources || sources.includes(s);
  const cats = await db.calendarCategory.findMany({ where: { organizationId: ctx.orgId } });
  const color = (key: string) => cats.find((c) => c.key === key)?.color ?? "#6B7280";
  const out: FeedEvent[] = [];
  const now = new Date();
  const soon = addDays(now, 7);

  if (want("events") && can(ctx, "calendar:view")) {
    const evs = await db.calendarEvent.findMany({
      where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "calendar:view", { corporateVisible: true }), OR: [{ visibility: "BRANCH" }, { createdById: ctx.user.id }], startsAt: { lt: to } },
      include: { category: true },
    });
    for (const e of evs) for (const occ of expand(e, from, to)) out.push({ id: `ev-${e.id}-${occ.start.getTime()}`, title: e.title, start: e.allDay ? day(occ.start) : occ.start.toISOString(), end: e.allDay ? day(addDays(occ.end, 1)) : occ.end.toISOString(), allDay: e.allDay, color: e.category?.color ?? color("CORPORATE"), url: `/calendario?evento=${e.id}`, extendedProps: { source: "events", category: e.category?.name ?? "Evento" } });
  }
  if (want("tasks") && can(ctx, "tasks:view")) {
    const tasks = await db.task.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, dueDate: { gte: from, lt: to }, status: { notIn: ["CANCELLED"] }, ...taskVisibility(ctx, branchScope(ctx, "tasks:view", { corporateVisible: true })) }, select: { id: true, title: true, dueDate: true, status: true } });
    for (const t of tasks) out.push({ id: `task-${t.id}`, title: `☐ ${t.title}`, start: t.dueDate!.toISOString(), color: t.status === "DONE" ? "#9CA3AF" : t.dueDate! < now ? color("EXPENSE") : t.dueDate! < soon ? color("DUE_SOON") : color("PENDING"), url: `/tareas/${t.id}`, extendedProps: { source: "tasks", category: "Tarea" } });
  }
  if (want("meetings") && can(ctx, "meetings:view")) {
    const ms = await db.meeting.findMany({ where: { organizationId: ctx.orgId, status: { not: "CANCELLED" }, startsAt: { gte: from, lt: to }, ...branchScope(ctx, "meetings:view", { corporateVisible: true }) } });
    for (const m of ms) out.push({ id: `meet-${m.id}`, title: m.title, start: m.startsAt.toISOString(), end: m.endsAt.toISOString(), color: color("MEETING"), url: `/reuniones/${m.id}`, extendedProps: { source: "meetings", category: "Reunión" } });
  }
  if (want("interviews") && can(ctx, "recruitment:view")) {
    const ivs = await db.interview.findMany({ where: { status: "SCHEDULED", scheduledAt: { gte: from, lt: to }, application: { organizationId: ctx.orgId, vacancy: branchScope(ctx, "recruitment:view") } }, include: { application: { include: { vacancy: true } } } });
    for (const i of ivs) out.push({ id: `iv-${i.id}`, title: `Entrevista: ${i.application.firstName} ${i.application.lastName}`, start: i.scheduledAt.toISOString(), end: new Date(i.scheduledAt.getTime() + i.durationMinutes * 60000).toISOString(), color: color("INTERVIEW"), url: `/reclutamiento/solicitudes/${i.applicationId}`, extendedProps: { source: "interviews", category: "Entrevista" } });
  }
  if (want("maintenance") && can(ctx, "maintenance:view")) {
    const mr = await db.maintenanceRequest.findMany({ where: { organizationId: ctx.orgId, scheduledAt: { gte: from, lt: to }, status: { in: ["SCHEDULED", "IN_PROGRESS", "REPORTED"] }, ...branchScope(ctx, "maintenance:view") } });
    for (const m of mr) out.push({ id: `mnt-${m.id}`, title: `Mantenimiento: ${m.title}`, start: m.scheduledAt!.toISOString(), color: color("MAINTENANCE"), url: `/mantenimiento/${m.id}`, extendedProps: { source: "maintenance", category: "Mantenimiento" } });
  }
  if (want("finance") && can(ctx, "finance:view")) {
    const obls = await db.financialObligation.findMany({ where: { organizationId: ctx.orgId, status: { in: ["PENDING", "PARTIAL"] }, dueDate: { gte: from, lt: to }, ...branchScope(ctx, "finance:view", { corporateVisible: can(ctx, "finance:view", null) }) } });
    for (const o of obls) {
      const bal = dec(o.totalAmount).minus(dec(o.paidAmount));
      out.push({ id: `obl-${o.id}`, title: `${o.direction === "PAYABLE" ? "Pagar" : "Cobrar"}: ${o.counterpartyName} ${formatMXN(bal)}`, start: day(o.dueDate), allDay: true, color: o.dueDate < soon ? color("DUE_SOON") : o.direction === "PAYABLE" ? color("EXPENSE") : color("INCOME"), url: `/finanzas/cuentas`, extendedProps: { source: "finance", category: o.direction === "PAYABLE" ? "Cuenta por pagar" : "Cuenta por cobrar" } });
    }
    const closings = await db.monthlyClosing.findMany({ where: { organizationId: ctx.orgId, status: "CLOSED", closedAt: { gte: from, lt: to } } });
    for (const c of closings) out.push({ id: `close-${c.id}`, title: `Cierre ${c.month}/${c.year}`, start: day(c.closedAt!), allDay: true, color: color("CLOSING"), url: "/finanzas/cierres", extendedProps: { source: "finance", category: "Cierre financiero" } });
  }
  if (want("timeoff") && can(ctx, "schedules:view")) {
    const offs = await db.dayOff.findMany({ where: { status: "APPROVED", startDate: { lt: to }, endDate: { gte: from }, employee: { organizationId: ctx.orgId, ...branchScope(ctx, "schedules:view") } }, include: { employee: true } });
    for (const o of offs) out.push({ id: `off-${o.id}`, title: `${o.employee.firstName} ${o.employee.lastName} (ausencia)`, start: day(o.startDate), end: day(addDays(o.endDate, 1)), allDay: true, color: color("TIME_OFF"), url: "/horarios/ausencias", extendedProps: { source: "timeoff", category: "Vacaciones y descansos" } });
  }
  if (want("training") && can(ctx, "hr:view")) {
    const tr = await db.employeeTraining.findMany({ where: { startedAt: { gte: from, lt: to }, employee: { organizationId: ctx.orgId, ...branchScope(ctx, "hr:view") } }, include: { employee: true } });
    for (const t of tr) out.push({ id: `tr-${t.id}`, title: `Capacitación: ${t.name} (${t.employee.firstName})`, start: day(t.startedAt!), allDay: true, color: color("TRAINING"), url: `/rh/empleados/${t.employeeId}`, extendedProps: { source: "training", category: "Capacitación" } });
  }
  if (want("marketing") && can(ctx, "marketing:view")) {
    const dates = await db.commercialDate.findMany({ where: { organizationId: ctx.orgId, date: { gte: from, lt: to }, ...branchScope(ctx, "marketing:view", { corporateVisible: true }) } });
    for (const c of dates) out.push({ id: `cd-${c.id}`, title: `📅 ${c.name}`, start: day(c.date), allDay: true, color: color("CORPORATE"), url: "/marketing/fechas", extendedProps: { source: "marketing", category: "Fecha comercial" } });
    const camps = await db.campaign.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, status: { in: ["PLANNED", "ACTIVE"] }, startDate: { lt: to }, endDate: { gte: from }, ...branchScope(ctx, "marketing:view", { corporateVisible: true }) } });
    for (const c of camps) out.push({ id: `camp-${c.id}`, title: `Campaña: ${c.name}`, start: day(c.startDate), end: day(addDays(c.endDate, 1)), allDay: true, color: color("CORPORATE"), url: `/marketing/${c.id}`, extendedProps: { source: "marketing", category: "Campaña" } });
  }
  return out;
}
