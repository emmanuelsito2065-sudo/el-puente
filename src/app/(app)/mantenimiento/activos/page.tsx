import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveAssetAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, employeeOptions, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { options, label } from "@/lib/labels";
import { assetFields } from "../fields";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Activos" };

export default async function AssetsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("maintenance:view");
  const p = listParams(await searchParams);
  const where: Prisma.AssetWhereInput = {
    organizationId: ctx.orgId, ...branchScope(ctx, "maintenance:view"), ...(p.get("estado") ? { status: p.get("estado") as "OPERATIONAL" } : { archivedAt: null }),
    ...(p.get("categoria") ? { category: p.get("categoria") as "OTHER" } : {}),
    ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" } }, { code: { contains: p.q, mode: "insensitive" } }, { serialNumber: { contains: p.q, mode: "insensitive" } }] } : {}),
  };
  const soon = new Date(Date.now() + 30 * 86400000);
  const [rows, total, bopts, bmap, eopts] = await Promise.all([
    db.asset.findMany({ where, orderBy: { code: "asc" }, skip: p.skip, take: p.pageSize, include: { responsible: true } }),
    db.asset.count({ where }), branchOptions(ctx, "maintenance:create"), branchNameMap(ctx.orgId), employeeOptions(ctx),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Refrigeradores, cámaras, iluminación, climatización, instalaciones eléctricas e hidráulicas, mobiliario y equipo administrativo.</p>
        {can(ctx, "maintenance:create") && <FormDialog wide title="Nuevo activo" triggerLabel="Nuevo activo" action={saveAssetAction} fields={assetFields({ branches: bopts, employees: eopts })} redirectTo="/mantenimiento/activos/" redirectWithId defaultValues={{ status: "OPERATIONAL", category: "REFRIGERATION", branchId: defaultBranchValue(ctx, "maintenance:create", false) }} />}
      </div>
      <ListFilters filters={[{ name: "q", label: "Código, nombre o serie", type: "search" }, { name: "categoria", label: "Categoría", type: "select", options: options("AssetCategory") }, { name: "estado", label: "Estado", type: "select", options: options("AssetStatus") }]} />
      <DataTable rows={rows} rowHref={(a) => `/mantenimiento/activos/${a.id}`} empty={<EmptyState title="Sin activos registrados" />} columns={[
        { key: "c", header: "Código", cell: (a) => a.code }, { key: "n", header: "Activo", cell: (a) => a.name }, { key: "k", header: "Categoría", cell: (a) => label("AssetCategory", a.category) },
        { key: "b", header: "Sucursal", cell: (a) => bmap.get(a.branchId) }, { key: "l", header: "Ubicación", cell: (a) => a.location ?? "—" },
        { key: "w", header: "Garantía", cell: (a) => (a.warrantyUntil ? <span className={a.warrantyUntil < soon ? "text-warning" : ""}>{formatDate(a.warrantyUntil)}</span> : "—") },
        { key: "s", header: "Estado", cell: (a) => <StatusBadge group="AssetStatus" value={a.status} /> },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
