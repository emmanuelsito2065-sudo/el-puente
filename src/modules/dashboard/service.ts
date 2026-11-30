/**
 * Indicadores del panel ejecutivo. Todos provienen de la base de datos (nunca cifras fijas).
 * Cada bloque se calcula solo si el usuario tiene permiso sobre el módulo correspondiente.
 * Las conversiones a número son únicamente para graficar; los cálculos se hacen con Decimal.
 */
import { db } from "@/server/db";
import { type AuthContext, can, branchScope } from "@/server/authz";
import { reportLines, financeScope } from "@/modules/finance/service";
import { objectiveProgress } from "@/modules/strategy/service";
import { taskVisibility } from "@/modules/work/service";
import { incomeStatement, plAmount, type Kind, type Group } from "@/lib/finance";
import { sum, dec, D } from "@/lib/money";
import { yearRange, MONTHS_SHORT_ES } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

export async function dashboardData(ctx: AuthContext, year: number, month: number | null) {
  const out: Record<string, unknown> = {};
  const range = month ? { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)) } : yearRange(year);
  const now = new Date();

  if (can(ctx, "organization:view")) {
    out.branches = await db.branch.count({ where: { organizationId: ctx.orgId, status: "ACTIVE", ...(ctx.activeBranchId ? { id: ctx.activeBranchId } : {}) } });
  }
  if (can(ctx, "hr:view")) out.activeEmployees = await db.employee.count({ where: { organizationId: ctx.orgId, status: { in: ["ACTIVE", "ON_LEAVE"] }, ...branchScope(ctx, "hr:view") } });
  if (can(ctx, "recruitment:view")) out.openVacancies = await db.jobVacancy.count({ where: { organizationId: ctx.orgId, status: "PUBLISHED", ...branchScope(ctx, "recruitment:view") } });

  if (can(ctx, "tasks:view")) {
    const base = taskVisibility(ctx, branchScope(ctx, "tasks:view", { corporateVisible: true }) as Prisma.TaskWhereInput);
    const open = { AND: [base, { organizationId: ctx.orgId, archivedAt: null, status: { notIn: ["DONE", "CANCELLED"] as ("DONE" | "CANCELLED")[] } }] };
    out.pendingTasks = await db.task.count({ where: open });
    out.overdueTasks = await db.task.count({ where: { AND: [open, { dueDate: { lt: now } }] } });
  }
  if (can(ctx, "maintenance:view")) out.pendingMaintenance = await db.maintenanceRequest.count({ where: { organizationId: ctx.orgId, status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] }, ...branchScope(ctx, "maintenance:view") } });

  if (can(ctx, "strategy:view")) {
    const objs = await db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, status: { not: "CANCELLED" }, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) }, orderBy: { dueDate: "asc" }, take: 8 });
    out.objectives = objs.map((o) => ({ id: o.id, title: o.title, pct: objectiveProgress(o.baselineValue, o.targetValue, o.currentValue), status: o.status, dueDate: o.dueDate }));
  }

  if (can(ctx, "finance:view")) {
    const yr = yearRange(year);
    const yearLines = await reportLines(ctx, yr.start, yr.end);
    const toPL = (l: (typeof yearLines)[number]) => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable });
    const periodLines = yearLines.filter((l) => l.transaction.date >= range.start && l.transaction.date < range.end);
    const is = incomeStatement(periodLines.map(toPL));
    const expenses = sum(periodLines.filter((l) => l.transaction.kind === "EXPENSE").map((l) => plAmount(toPL(l))));
    out.finance = { revenue: is.netRevenue.toFixed(2), expenses: expenses.toFixed(2), net: is.netResult.toFixed(2), warnings: is.warnings, hasData: periodLines.length > 0 };

    // Evolución mensual del año
    out.monthly = MONTHS_SHORT_ES.map((m, i) => {
      const ls = yearLines.filter((l) => l.transaction.date.getUTCMonth() === i);
      const inc = sum(ls.filter((l) => l.transaction.kind === "INCOME").map((l) => plAmount(toPL(l))));
      const exp = sum(ls.filter((l) => l.transaction.kind === "EXPENSE").map((l) => plAmount(toPL(l))));
      return { mes: m, Ingresos: Number(inc.toFixed(2)), Gastos: Number(exp.toFixed(2)), Resultado: Number(inc.minus(exp).toFixed(2)) };
    });

    // Distribución de gastos por categoría (periodo)
    const byCat = new Map<string, InstanceType<typeof D>>();
    for (const l of periodLines.filter((x) => x.transaction.kind === "EXPENSE")) byCat.set(l.category?.name ?? "Sin categoría", (byCat.get(l.category?.name ?? "Sin categoría") ?? new D(0)).plus(plAmount(toPL(l))));
    out.expenseByCategory = [...byCat.entries()].sort((a, b) => b[1].cmp(a[1])).slice(0, 8).map(([label, v]) => ({ label, value: Number(v.toFixed(2)) }));

    // Comparación entre sucursales (solo vista consolidada)
    if (!ctx.activeBranchId) {
      const branches = await db.branch.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, select: { id: true, name: true } });
      out.branchComparison = branches.filter((b) => can(ctx, "finance:view", b.id)).map((b) => {
        const ls = periodLines.filter((l) => l.transaction.branchId === b.id);
        const inc = sum(ls.filter((l) => l.transaction.kind === "INCOME").map((l) => plAmount(toPL(l))));
        const exp = sum(ls.filter((l) => l.transaction.kind === "EXPENSE").map((l) => plAmount(toPL(l))));
        return { sucursal: b.name.replace("Dulcería y Abarrotes El Puente — ", ""), Ingresos: Number(inc.toFixed(2)), Gastos: Number(exp.toFixed(2)) };
      });
    }

    // Presupuesto autorizado vs ejecución (año)
    const budgets = await db.budget.findMany({ where: { organizationId: ctx.orgId, year, status: { in: ["APPROVED", "CLOSED"] }, ...(financeScope(ctx) as Prisma.BudgetWhereInput) }, include: { lines: { include: { category: true } } } });
    if (budgets.length) {
      out.budgetVsActual = MONTHS_SHORT_ES.map((m, i) => {
        const b = sum(budgets.flatMap((x) => x.lines.filter((l) => l.month === i + 1 && l.category.kind === "EXPENSE").map((l) => l.amount)));
        const a = sum(yearLines.filter((l) => l.transaction.date.getUTCMonth() === i && l.transaction.kind === "EXPENSE").map((l) => plAmount(toPL(l))));
        return { mes: m, Presupuesto: Number(b.toFixed(2)), Ejecutado: Number(a.toFixed(2)) };
      });
    }

    const scope = financeScope(ctx);
    out.pendingApprovals = await db.financialTransaction.count({ where: { organizationId: ctx.orgId, status: "PENDING_APPROVAL", ...scope } });
    const overdueObl = await db.financialObligation.findMany({ where: { organizationId: ctx.orgId, status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: now }, ...(scope as Prisma.FinancialObligationWhereInput) }, select: { totalAmount: true, paidAmount: true, direction: true } });
    out.overduePayables = sum(overdueObl.filter((o) => o.direction === "PAYABLE").map((o) => dec(o.totalAmount).minus(dec(o.paidAmount)))).toFixed(2);
    out.overdueCount = overdueObl.length;
  }

  // Alertas
  const alerts: { level: "critical" | "warning" | "info"; text: string; href: string }[] = [];
  if (typeof out.pendingApprovals === "number" && out.pendingApprovals > 0 && can(ctx, "finance:approve")) alerts.push({ level: "warning", text: `${out.pendingApprovals} movimiento(s) financieros esperan aprobación`, href: "/finanzas/movimientos?estado=PENDING_APPROVAL" });
  if (typeof out.overdueCount === "number" && out.overdueCount > 0) alerts.push({ level: "critical", text: `${out.overdueCount} cuenta(s) por pagar/cobrar vencidas`, href: "/finanzas/cuentas?vencidas=1" });
  if (typeof out.overdueTasks === "number" && out.overdueTasks > 0) alerts.push({ level: "warning", text: `${out.overdueTasks} tarea(s) vencidas`, href: "/tareas" });
  if (can(ctx, "quality:view")) {
    const crit = await db.incident.count({ where: { organizationId: ctx.orgId, status: { not: "CLOSED" }, severity: { in: ["HIGH", "CRITICAL"] }, ...branchScope(ctx, "quality:view") } });
    if (crit) alerts.push({ level: "critical", text: `${crit} incidencia(s) de severidad alta o crítica abiertas`, href: "/calidad" });
  }
  if (can(ctx, "maintenance:view")) {
    const urgent = await db.maintenanceRequest.count({ where: { organizationId: ctx.orgId, status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] }, priority: "URGENT", ...branchScope(ctx, "maintenance:view") } });
    if (urgent) alerts.push({ level: "critical", text: `${urgent} mantenimiento(s) urgentes pendientes`, href: "/mantenimiento" });
    const warranty = await db.asset.count({ where: { organizationId: ctx.orgId, archivedAt: null, warrantyUntil: { gte: now, lt: new Date(now.getTime() + 30 * 86400000) }, ...branchScope(ctx, "maintenance:view") } });
    if (warranty) alerts.push({ level: "info", text: `${warranty} garantía(s) de activos vencen en 30 días`, href: "/mantenimiento/activos" });
  }
  if (can(ctx, "schedules:approve")) {
    const req = await db.dayOff.count({ where: { status: "REQUESTED", employee: { organizationId: ctx.orgId, ...branchScope(ctx, "schedules:approve") } } });
    if (req) alerts.push({ level: "info", text: `${req} solicitud(es) de ausencia por resolver`, href: "/horarios/ausencias" });
  }
  out.alerts = alerts;
  return out;
}
