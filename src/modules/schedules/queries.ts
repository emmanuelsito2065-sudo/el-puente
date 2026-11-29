import { db } from "@/server/db";
import { type AuthContext, branchScope, can } from "@/server/authz";
import { getSetting } from "@/server/services/settings";

/** Empleados visibles para planificación + sus turnos y ausencias en el rango. */
export async function scheduleData(ctx: AuthContext, from: Date, to: Date) {
  const full = can(ctx, "schedules:view");
  const empWhere = full
    ? { organizationId: ctx.orgId, status: { in: ["ACTIVE" as const, "ON_LEAVE" as const] }, ...branchScope(ctx, "schedules:view") }
    : { id: ctx.user.employeeId ?? "__none__" };
  const employees = await db.employee.findMany({ where: empWhere, orderBy: [{ branchId: "asc" }, { firstName: "asc" }], include: { position: true } });
  const ids = employees.map((e) => e.id);
  const [assignments, daysOff, tz] = await Promise.all([
    db.shiftAssignment.findMany({ where: { employeeId: { in: ids }, status: "SCHEDULED", startAt: { lt: to }, endAt: { gt: from } }, include: { shift: true }, orderBy: { startAt: "asc" } }),
    db.dayOff.findMany({ where: { employeeId: { in: ids }, status: { in: ["APPROVED", "REQUESTED"] }, startDate: { lt: to }, endDate: { gte: from } } }),
    getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId),
  ]);
  return { employees, assignments, daysOff, tz, full };
}

export function mondayOf(dateStr?: string) {
  const d = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00Z`) : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}
