import { requirePage } from "@/server/context";
import { scopesFor, ORG } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, Pagination, listParams } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { branchNameMap } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Auditoría" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("audit:view");
  const p = listParams(await searchParams, { pageSize: 50 });
  const scopes = scopesFor(ctx, "audit:view");
  const entity = p.get("entidad");
  const act = p.get("accion");
  const where = {
    organizationId: ctx.orgId,
    ...(scopes === ORG ? {} : { branchId: { in: scopes } }),
    ...(entity ? { entityType: entity } : {}),
    ...(act ? { action: act } : {}),
    ...(p.q ? { OR: [{ userName: { contains: p.q, mode: "insensitive" as const } }, { entityId: p.q }, { context: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const [logs, total, entities, actions, bmap] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where: { organizationId: ctx.orgId }, distinct: ["entityType"], select: { entityType: true } }),
    db.auditLog.findMany({ where: { organizationId: ctx.orgId }, distinct: ["action"], select: { action: true } }),
    branchNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="border-b border-border px-4 py-3 text-sm text-muted">Bitácora de solo inserción: no puede modificarse ni eliminarse (protegida en la base de datos). No contiene contraseñas ni tokens.</div>
      <ListFilters
        filters={[
          { name: "q", label: "Usuario, id o contexto", type: "search" },
          { name: "entidad", label: "Entidad", type: "select", options: entities.map((e) => ({ value: e.entityType, label: e.entityType })) },
          { name: "accion", label: "Acción", type: "select", options: actions.map((a) => ({ value: a.action, label: a.action })) },
        ]}
      />
      <DataTable
        rows={logs}
        empty={<EmptyState title="Sin registros de auditoría" />}
        columns={[
          { key: "date", header: "Fecha", cell: (l) => <span className="whitespace-nowrap">{formatDateTime(l.createdAt)}</span> },
          { key: "user", header: "Usuario", cell: (l) => l.userName ?? "Sistema" },
          { key: "action", header: "Acción", cell: (l) => <code className="text-xs">{l.action}</code> },
          { key: "entity", header: "Registro", cell: (l) => <span className="text-xs">{l.entityType}{l.entityId ? ` · ${l.entityId.slice(0, 12)}` : ""}</span> },
          { key: "branch", header: "Sucursal", cell: (l) => (l.branchId ? bmap.get(l.branchId) : "—") },
          { key: "ctx", header: "Detalle", cell: (l) => <span className="line-clamp-2 max-w-md break-all text-xs text-muted">{l.context ?? (l.after ? JSON.stringify(l.after).slice(0, 160) : "")}</span> },
          { key: "ip", header: "IP", cell: (l) => <span className="text-xs text-muted">{l.ip ?? "—"}</span> },
        ]}
      />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
