import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveIncidentAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, userOptions, defaultBranchValue } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime, toDateTimeInput } from "@/lib/dates";
import { options, label } from "@/lib/labels";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Incidencias" };

export default async function IncidentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("quality:view");
  const p = listParams(await searchParams);
  const where: Prisma.IncidentWhereInput = {
    organizationId: ctx.orgId, ...branchScope(ctx, "quality:view"),
    ...(p.get("estado") ? { status: p.get("estado") as "OPEN" } : { status: { not: "CLOSED" } }),
    ...(p.get("severidad") ? { severity: p.get("severidad") as "HIGH" } : {}), ...(p.get("tipo") ? { type: p.get("tipo") } : {}),
  };
  const [rows, total, bopts, bmap, uopts, tz] = await Promise.all([
    db.incident.findMany({ where, orderBy: [{ severity: "desc" }, { occurredAt: "desc" }], skip: p.skip, take: p.pageSize }),
    db.incident.count({ where }), branchOptions(ctx, "quality:create"), branchNameMap(ctx.orgId), userOptions(ctx), getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Registre incidencias de seguridad, calidad, clientes, personal o instalaciones y dé seguimiento hasta su cierre con acción correctiva.</p>
        {can(ctx, "quality:create") && <FormDialog wide title="Registrar incidencia" triggerLabel="Registrar incidencia" action={saveIncidentAction} redirectTo="/calidad/incidencias/" redirectWithId
          defaultValues={{ type: "QUALITY", severity: "MEDIUM", occurredAt: toDateTimeInput(new Date(), tz), branchId: defaultBranchValue(ctx, "quality:create", false) }}
          fields={[
            { name: "title", label: "Título", required: true, full: true }, { name: "branchId", label: "Sucursal", type: "select", options: bopts, required: true },
            { name: "occurredAt", label: "Fecha y hora", type: "datetime", required: true }, { name: "type", label: "Tipo", type: "select", options: options("IncidentType"), required: true },
            { name: "severity", label: "Severidad", type: "select", options: options("Severity"), required: true }, { name: "assignedUserId", label: "Responsable del seguimiento", type: "select", options: uopts, emptyLabel: "—" },
            { name: "description", label: "Descripción de lo ocurrido", type: "textarea", required: true }, { name: "correctiveAction", label: "Acción correctiva propuesta", type: "textarea" },
          ]} />}
      </div>
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("IncidentStatus") }, { name: "severidad", label: "Severidad", type: "select", options: options("Severity") }, { name: "tipo", label: "Tipo", type: "select", options: options("IncidentType") }]} />
      <DataTable rows={rows} rowHref={(i) => `/calidad/incidencias/${i.id}`} empty={<EmptyState title="Sin incidencias abiertas" />} columns={[
        { key: "t", header: "Incidencia", cell: (i) => i.title }, { key: "k", header: "Tipo", cell: (i) => label("IncidentType", i.type) },
        { key: "sv", header: "Severidad", cell: (i) => <StatusBadge group="Severity" value={i.severity} /> }, { key: "b", header: "Sucursal", cell: (i) => bmap.get(i.branchId) },
        { key: "d", header: "Ocurrió", cell: (i) => formatDateTime(i.occurredAt, tz) }, { key: "s", header: "Estado", cell: (i) => <StatusBadge group="IncidentStatus" value={i.status} /> },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
