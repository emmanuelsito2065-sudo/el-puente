import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveSupplierAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { supplierFields } from "./fields";

export const metadata = { title: "Proveedores" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("suppliers:view");
  const p = listParams(await searchParams, { sort: "name", dir: "asc" });
  const where = {
    organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "suppliers:view", { corporateVisible: true }),
    ...(p.get("estado") === "inactivos" ? { isActive: false } : { isActive: true }),
    ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" as const } }, { offerings: { contains: p.q, mode: "insensitive" as const } }, { rfc: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total, bopts, bmap] = await Promise.all([
    db.supplier.findMany({ where, orderBy: { name: "asc" }, skip: p.skip, take: p.pageSize, include: { evaluations: { select: { quality: true, punctuality: true, price: true, service: true } }, _count: { select: { quotes: true } } } }),
    db.supplier.count({ where }),
    branchOptions(ctx, "suppliers:create", { includeCorporate: true }), branchNameMap(ctx.orgId),
  ]);
  const rating = (e: { quality: number; punctuality: number; price: number; service: number }[]) => (e.length ? (e.reduce((t, x) => t + (x.quality + x.punctuality + x.price + x.service) / 4, 0) / e.length).toFixed(1) : null);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Información de referencia de proveedores. Las existencias y la recepción de mercancía no forman parte del sistema.</p>
        {can(ctx, "suppliers:create") && <FormDialog wide title="Nuevo proveedor" triggerLabel="Nuevo proveedor" action={saveSupplierAction} fields={supplierFields(bopts)} redirectTo="/proveedores/" redirectWithId defaultValues={{ isActive: true, branchId: defaultBranchValue(ctx, "suppliers:create") }} />}
      </div>
      <ListFilters filters={[{ name: "q", label: "Nombre, RFC o producto/servicio", type: "search" }, { name: "estado", label: "Estado", type: "select", options: [{ value: "inactivos", label: "Inactivos" }] }]} />
      <DataTable rows={rows} rowHref={(s) => `/proveedores/${s.id}`} empty={<EmptyState title="Sin proveedores" />} columns={[
        { key: "n", header: "Proveedor", cell: (s) => s.name },
        { key: "o", header: "Ofrece", cell: (s) => <span className="line-clamp-1 text-xs text-muted">{s.offerings}</span> },
        { key: "c", header: "Contacto", cell: (s) => <span className="text-xs">{[s.contactName, s.phone].filter(Boolean).join(" · ")}</span> },
        { key: "t", header: "Crédito", cell: (s) => (s.creditDays !== null ? `${s.creditDays} días` : "—") },
        { key: "b", header: "Ámbito", cell: (s) => branchLabel(bmap, s.branchId) },
        { key: "q", header: "Cotizaciones", align: "right", cell: (s) => s._count.quotes },
        { key: "r", header: "Evaluación", align: "right", cell: (s) => { const r = rating(s.evaluations); return r ? <Badge tone={Number(r) >= 4 ? "positive" : Number(r) >= 3 ? "warning" : "negative"}>{r} / 5</Badge> : "—"; } },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
