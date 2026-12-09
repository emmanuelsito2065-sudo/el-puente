import { requirePage } from "@/server/context";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, listParams, Pagination } from "@/components/shared/page";
import { BranchChoice } from "@/components/schedules/branch-choice";
import { resolvePlanBranch } from "@/modules/schedules/plan";
import { branchOptions } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Historial de horarios" };

const WHAT: Record<string, string> = {
  ScheduleCell: "Horario", Shift: "Plantilla de turno", ShiftAssignment: "Turno", DayOff: "Descanso o ausencia", CoverageRule: "Mínimo por puesto", BranchHours: "Horario de la tienda",
};
const ACTION: Record<string, string> = { CREATE: "Agregó", UPDATE: "Cambió", CANCEL: "Quitó", ARCHIVE: "Quitó", DELETE: "Quitó", APPROVE: "Aprobó", REJECT: "Rechazó" };

function describe(after: unknown, context: string | null): string {
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>;
  if (a.persona && a.fecha) return `${a.persona} · ${a.fecha} → ${a.cambio}${a.cubre ? " (cubre a otra persona)" : ""}`;
  if (typeof a.creados === "number") return `${context ?? ""}: ${a.creados} día(s) llenados${a.omitidos ? `, ${a.omitidos} omitidos` : ""}`;
  if (a.name) return String(a.name);
  if (a.openTime) return `Abre ${a.openTime}, cierra ${a.closeTime}, tarde desde ${a.middayTime}, mínimo ${a.minStaff}`;
  return context ?? "";
}

export default async function ScheduleHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("schedules:view");
  const branchId = await resolvePlanBranch(ctx);
  if (!branchId) return <BranchChoice branches={await branchOptions(ctx, "schedules:view")} />;
  const p = listParams(await searchParams);
  const where = { organizationId: ctx.orgId, branchId, entityType: { in: Object.keys(WHAT) } };
  const [rows, total, tz] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.auditLog.count({ where }),
    getSetting(ctx.orgId, "general.timezone", branchId),
  ]);
  return (
    <Card>
      <p className="border-b border-border px-4 py-3 text-sm text-muted">Cada cambio de horario queda guardado: quién lo hizo, cuándo y qué cambió. Este historial no se puede borrar.</p>
      <DataTable rows={rows} empty={<EmptyState title="Sin cambios todavía" />} columns={[
        { key: "d", header: "Fecha", cell: (r) => <span className="whitespace-nowrap tabular-nums">{formatDateTime(r.createdAt, tz)}</span> },
        { key: "u", header: "Quién", cell: (r) => r.userName ?? "Sistema" },
        { key: "a", header: "Qué hizo", cell: (r) => `${ACTION[r.action] ?? r.action} · ${WHAT[r.entityType] ?? r.entityType}` },
        { key: "x", header: "Detalle", cell: (r) => <span className="text-muted">{describe(r.after, r.context)}</span> },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
