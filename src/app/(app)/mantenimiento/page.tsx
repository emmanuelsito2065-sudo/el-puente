import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, StatCard, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveMaintenanceAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, userOptions, supplierOptions, defaultBranchValue } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";
import { formatMXN, sum } from "@/lib/money";
import { options } from "@/lib/labels";
import { requestFields } from "./fields";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Mantenimiento" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("maintenance:view");
  const p = listParams(await searchParams);
  const scope = { organizationId: ctx.orgId, ...branchScope(ctx, "maintenance:view") };
  const where: Prisma.MaintenanceRequestWhereInput = {
    ...scope,
    ...(p.get("estado") ? { status: p.get("estado") as "REPORTED" } : { status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] } }),
    ...(p.get("tipo") ? { type: p.get("tipo") as "PREVENTIVE" } : {}), ...(p.get("prioridad") ? { priority: p.get("prioridad") as "HIGH" } : {}),
    ...(p.q ? { title: { contains: p.q, mode: "insensitive" } } : {}),
  };
  const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
  const [rows, total, open, urgent, costs, bopts, bmap, uopts, sopts, assets, tz] = await Promise.all([
    db.maintenanceRequest.findMany({ where, orderBy: [{ priority: "desc" }, { createdAt: "asc" }], skip: p.skip, take: p.pageSize, include: { asset: true } }),
    db.maintenanceRequest.count({ where }),
    db.maintenanceRequest.count({ where: { ...scope, status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] } } }),
    db.maintenanceRequest.count({ where: { ...scope, status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] }, priority: { in: ["HIGH", "URGENT"] } } }),
    db.maintenanceRequest.findMany({ where: { ...scope, status: "COMPLETED", completedAt: { gte: yearStart } }, select: { cost: true } }),
    branchOptions(ctx, "maintenance:create"), branchNameMap(ctx.orgId), userOptions(ctx), supplierOptions(ctx.orgId),
    db.asset.findMany({ where: { ...scope, archivedAt: null }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Solicitudes abiertas" value={open} />
        <StatCard label="Prioridad alta o urgente" value={urgent} tone={urgent ? "warning" : "neutral"} />
        <StatCard label="Costo de mantenimiento del año" value={formatMXN(sum(costs.map((c) => c.cost ?? 0)))} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="text-sm text-muted">Reporte fallas y programe mantenimientos. Los planes preventivos generan solicitudes automáticamente al vencer.</p>
          {can(ctx, "maintenance:create") && <FormDialog wide title="Nueva solicitud de mantenimiento" triggerLabel="Reportar / programar" action={saveMaintenanceAction} redirectTo="/mantenimiento/" redirectWithId
            fields={requestFields({ branches: bopts, assets: assets.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` })), users: uopts, suppliers: sopts })} defaultValues={{ type: "CORRECTIVE", priority: "MEDIUM", branchId: defaultBranchValue(ctx, "maintenance:create", false) }} />}
        </div>
        <ListFilters filters={[
          { name: "q", label: "Buscar", type: "search" }, { name: "estado", label: "Estado", type: "select", options: options("MaintenanceStatus") },
          { name: "tipo", label: "Tipo", type: "select", options: options("MaintenanceType") }, { name: "prioridad", label: "Prioridad", type: "select", options: options("Priority") },
        ]} />
        <DataTable rows={rows} rowHref={(m) => `/mantenimiento/${m.id}`} empty={<EmptyState title="Sin solicitudes" />} columns={[
          { key: "t", header: "Solicitud", cell: (m) => m.title }, { key: "a", header: "Activo", cell: (m) => (m.asset ? `${m.asset.code} · ${m.asset.name}` : "—") },
          { key: "b", header: "Sucursal", cell: (m) => bmap.get(m.branchId) }, { key: "ty", header: "Tipo", cell: (m) => <StatusBadge group="MaintenanceType" value={m.type} /> },
          { key: "p", header: "Prioridad", cell: (m) => <StatusBadge group="Priority" value={m.priority} /> }, { key: "s", header: "Programado", cell: (m) => formatDateTime(m.scheduledAt, tz) },
          { key: "st", header: "Estado", cell: (m) => <StatusBadge group="MaintenanceStatus" value={m.status} /> },
        ]} />
        <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
      </Card>
    </div>
  );
}
