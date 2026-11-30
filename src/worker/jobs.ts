/**
 * Trabajos en segundo plano (independientes del navegador). Todos son idempotentes:
 * pueden ejecutarse varias veces sin duplicar notificaciones (dedupeKey) ni registros.
 */
import { db } from "@/server/db";
import { logger } from "@/server/logger";
import { notify, usersWithPermission } from "@/server/services/notifications";
import { getSetting } from "@/server/services/settings";
import { generatePreventiveRequests } from "@/modules/operations/service";
import { backupDatabase, backupFiles, applyRetention } from "@/server/services/backups";
import { formatMXN, dec } from "@/lib/money";

const today = () => new Date().toISOString().slice(0, 10);

/** Envía recordatorios vencidos. La transición PENDING→SENT es atómica (no se duplica). */
export async function processReminders(now = new Date()) {
  const due = await db.reminder.findMany({ where: { status: "PENDING", remindAt: { lte: now } }, take: 500 });
  let sent = 0;
  for (const r of due) {
    const claimed = await db.reminder.updateMany({ where: { id: r.id, status: "PENDING" }, data: { status: "SENT", sentAt: now } });
    if (!claimed.count) continue;
    const link = r.entityType === "CalendarEvent" ? `/calendario?evento=${r.entityId}` : r.entityType === "Task" ? `/tareas/${r.entityId}` : "/calendario";
    await notify(r.organizationId, [r.userId], { type: "REMINDER", priority: "HIGH", title: r.message, link, dedupeKey: `reminder:${r.id}` });
    sent++;
  }
  return sent;
}

export async function taskAlerts(now = new Date()) {
  const orgs = await db.organization.findMany({ select: { id: true } });
  let n = 0;
  for (const o of orgs) {
    const hours = await getSetting(o.id, "notifications.taskDueSoonHours");
    const soon = new Date(now.getTime() + hours * 3600000);
    const tasks = await db.task.findMany({ where: { organizationId: o.id, archivedAt: null, status: { notIn: ["DONE", "CANCELLED"] }, dueDate: { not: null, lte: soon }, assigneeUserId: { not: null } } });
    for (const t of tasks) {
      const overdue = t.dueDate! < now;
      n += await notify(o.id, [t.assigneeUserId], {
        type: overdue ? "TASK_OVERDUE" : "TASK_DUE_SOON", priority: overdue ? "HIGH" : "NORMAL",
        title: overdue ? `Tarea vencida: ${t.title}` : `Tarea próxima a vencer: ${t.title}`, link: `/tareas/${t.id}`, entityType: "Task", entityId: t.id,
        dedupeKey: overdue ? `task-overdue:${t.id}:${today()}` : `task-soon:${t.id}:${t.dueDate!.toISOString()}`,
      });
    }
  }
  return n;
}

export async function obligationAlerts(now = new Date()) {
  const orgs = await db.organization.findMany({ select: { id: true } });
  let n = 0;
  for (const o of orgs) {
    const days = await getSetting(o.id, "notifications.obligationDueSoonDays");
    const soon = new Date(now.getTime() + days * 86400000);
    const obls = await db.financialObligation.findMany({ where: { organizationId: o.id, status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lte: soon } } });
    for (const ob of obls) {
      const users = await usersWithPermission(o.id, "finance:view", ob.branchId);
      const overdue = ob.dueDate < now;
      const bal = dec(ob.totalAmount).minus(dec(ob.paidAmount));
      n += await notify(o.id, users, {
        type: overdue ? "OBLIGATION_OVERDUE" : "OBLIGATION_DUE_SOON", priority: overdue ? "HIGH" : "NORMAL",
        title: `${ob.direction === "PAYABLE" ? "Pago" : "Cobro"} ${overdue ? "vencido" : "próximo"}: ${ob.counterpartyName} (${formatMXN(bal)})`, link: "/finanzas/cuentas",
        entityType: "FinancialObligation", entityId: ob.id, dedupeKey: overdue ? `obl-overdue:${ob.id}:${today()}` : `obl-soon:${ob.id}`,
      });
    }
  }
  return n;
}

export async function maintenanceJobs(now = new Date()) {
  const created = await generatePreventiveRequests(now);
  const orgs = await db.organization.findMany({ select: { id: true } });
  let n = 0;
  for (const o of orgs) {
    const days = await getSetting(o.id, "maintenance.warrantyAlertDays");
    const assets = await db.asset.findMany({ where: { organizationId: o.id, archivedAt: null, warrantyUntil: { gte: now, lte: new Date(now.getTime() + days * 86400000) } } });
    for (const a of assets) {
      const users = await usersWithPermission(o.id, "maintenance:edit", a.branchId);
      n += await notify(o.id, users, { type: "WARRANTY", title: `La garantía de ${a.code} ${a.name} vence pronto`, link: `/mantenimiento/activos/${a.id}`, dedupeKey: `warranty:${a.id}:${a.warrantyUntil!.toISOString().slice(0, 10)}` });
    }
    const pending = await db.maintenanceRequest.findMany({ where: { organizationId: o.id, status: "REPORTED", planId: { not: null }, assignedUserId: null } });
    for (const m of pending) {
      const users = await usersWithPermission(o.id, "maintenance:edit", m.branchId);
      n += await notify(o.id, users, { type: "MAINTENANCE_DUE", title: `Mantenimiento preventivo pendiente: ${m.title}`, link: `/mantenimiento/${m.id}`, dedupeKey: `mnt-due:${m.id}` });
    }
  }
  return { created, notifications: n };
}

export async function scheduledBackup() {
  const orgs = await db.organization.findMany({ select: { id: true } });
  const retention = orgs[0] ? await getSetting(orgs[0].id, "backups.retentionDays") : 30;
  const d = await backupDatabase("SCHEDULE");
  const f = await backupFiles("SCHEDULE");
  const removed = await applyRetention(retention);
  if (!d.ok) {
    for (const o of orgs) await notify(o.id, await usersWithPermission(o.id, "backups:manage", null), { type: "BACKUP_FAILED", priority: "URGENT", title: "El respaldo programado falló", link: "/configuracion/respaldos", dedupeKey: `backup-failed:${today()}` });
  }
  logger.info("scheduled_backup", { db: d.ok, files: f.ok, removed });
  return { db: d.ok, files: f.ok, removed };
}

export async function cleanup(now = new Date()) {
  const s = await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const r = await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: now } } });
  return { sessions: s.count, buckets: r.count };
}
