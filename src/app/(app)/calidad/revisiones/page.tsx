import { requirePage } from "@/server/context";
import { branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { branchNameMap, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { options } from "@/lib/labels";

export const metadata = { title: "Revisiones" };

export default async function RunsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("quality:view");
  const p = listParams(await searchParams);
  const where = { template: { organizationId: ctx.orgId }, ...branchScope(ctx, "quality:view"), ...(p.get("estado") ? { status: p.get("estado") as "PENDING" } : {}) };
  const [rows, total, bmap, umap] = await Promise.all([
    db.checklistRun.findMany({ where, orderBy: [{ status: "asc" }, { scheduledFor: "desc" }], skip: p.skip, take: p.pageSize, include: { template: true, _count: { select: { incidents: true } } } }),
    db.checklistRun.count({ where }), branchNameMap(ctx.orgId), userNameMap(ctx.orgId),
  ]);
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  return (
    <Card>
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("ChecklistRunStatus") }]} />
      <DataTable rows={rows} rowHref={(r) => `/calidad/revisiones/${r.id}`} empty={<EmptyState title="Sin revisiones" description="Programe revisiones desde «Listas de verificación»." />} columns={[
        { key: "t", header: "Lista", cell: (r) => r.template.name }, { key: "b", header: "Sucursal", cell: (r) => bmap.get(r.branchId) },
        { key: "d", header: "Fecha", cell: (r) => <span className={r.status === "PENDING" && r.scheduledFor < today ? "text-negative" : ""}>{formatDate(r.scheduledFor)}</span> },
        { key: "u", header: "Responsable", cell: (r) => (r.assignedUserId ? umap.get(r.assignedUserId) : "—") },
        { key: "sc", header: "Cumplimiento", align: "right", cell: (r) => (r.score ? `${r.score.toFixed(0)}%` : "—") },
        { key: "i", header: "Incidencias", align: "right", cell: (r) => r._count.incidents },
        { key: "s", header: "Estado", cell: (r) => <StatusBadge group="ChecklistRunStatus" value={r.status} /> },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
