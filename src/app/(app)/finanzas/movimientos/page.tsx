import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, Pagination, listParams } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { ExportCsvButton } from "@/components/shared/export-csv";
import { TransactionFormDialog } from "../transaction-form";
import { saveTransactionAction } from "@/app/actions/finance";
import { financeScope } from "@/modules/finance/service";
import { financeFormData } from "@/modules/finance/queries";
import { branchNameMap, branchLabel } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label, options } from "@/lib/labels";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Movimientos financieros" };

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const p = listParams(await searchParams, { sort: "date" });
  const from = p.get("desde");
  const to = p.get("hasta");
  const where: Prisma.FinancialTransactionWhereInput = {
    organizationId: ctx.orgId, ...financeScope(ctx),
    ...(p.get("tipo") ? { kind: p.get("tipo") as "INCOME" } : {}),
    ...(p.get("estado") ? { status: p.get("estado") as "APPROVED" } : {}),
    ...(p.get("categoria") ? { lines: { some: { categoryId: p.get("categoria") } } } : {}),
    ...(from || to ? { date: { ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}) } } : {}),
    ...(p.q ? { OR: [{ concept: { contains: p.q, mode: "insensitive" } }, { counterpartyName: { contains: p.q, mode: "insensitive" } }, ...(/^\d+$/.test(p.q) ? [{ folio: Number(p.q) }] : [])] } : {}),
  };
  const orderBy = p.sort === "total" ? { total: p.dir } : p.sort === "folio" ? { folio: p.dir } : [{ date: p.dir }, { folio: p.dir }];
  const [rows, total, cats, bmap, formData] = await Promise.all([
    db.financialTransaction.findMany({ where, orderBy, skip: p.skip, take: p.pageSize, include: { lines: { include: { category: true } } } }),
    db.financialTransaction.count({ where }),
    db.financialCategory.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    branchNameMap(ctx.orgId),
    can(ctx, "finance:create") ? financeFormData(ctx) : Promise.resolve(null),
  ]);
  const exportRows = can(ctx, "finance:export")
    ? (await db.financialTransaction.findMany({ where, orderBy: { date: "asc" }, take: 5000, include: { lines: { include: { category: true } } } })).flatMap((t) =>
        t.lines.map((l) => [t.folio, t.date.toISOString().slice(0, 10), label("TransactionKind", t.kind), t.concept, l.category?.name ?? "", branchLabel(bmap, t.branchId), l.base.toFixed(2), l.taxAmount.toFixed(2), l.total.toFixed(2), label("TaxTreatment", l.taxTreatment), label("TransactionStatus", t.status), t.isReversal ? "Sí" : "No"]))
    : null;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Los movimientos aprobados no se modifican: se corrigen con reversos o ajustes documentados.</p>
        <div className="flex gap-2">
          {exportRows && <ExportCsvButton filename="movimientos.csv" rows={[["Folio", "Fecha", "Tipo", "Concepto", "Categoría", "Sucursal", "Base", "IVA", "Total", "Tratamiento IVA", "Estado", "Reverso"], ...exportRows]} />}
          {formData && <TransactionFormDialog action={saveTransactionAction} defaults={{ branchId: ctx.activeBranchId ?? "" }} {...formData} />}
        </div>
      </div>
      <ListFilters filters={[
        { name: "q", label: "Concepto, contraparte o folio", type: "search" },
        { name: "tipo", label: "Tipo", type: "select", options: options("TransactionKind") },
        { name: "estado", label: "Estado", type: "select", options: options("TransactionStatus") },
        { name: "categoria", label: "Categoría", type: "select", options: cats.map((c) => ({ value: c.id, label: c.name })) },
        { name: "desde", label: "Desde", type: "date" },
        { name: "hasta", label: "Hasta", type: "date" },
      ]} />
      <DataTable rows={rows} sort={{ key: p.sort, dir: p.dir }} baseQuery={p.query} rowHref={(t) => `/finanzas/movimientos/${t.id}`}
        empty={<EmptyState title="Sin movimientos" description="Registre ingresos, gastos, transferencias, préstamos y demás movimientos administrativos." />}
        columns={[
          { key: "folio", header: "Folio", sortable: true, cell: (t) => `#${t.folio}` },
          { key: "date", header: "Fecha", sortable: true, cell: (t) => formatDate(t.date) },
          { key: "c", header: "Concepto", cell: (t) => <span>{t.concept}{t.isReversal && <span className="ml-1 text-xs text-negative">(reverso)</span>}</span> },
          { key: "k", header: "Tipo", cell: (t) => label("TransactionKind", t.kind) },
          { key: "cat", header: "Categoría", cell: (t) => [...new Set(t.lines.map((l) => l.category?.name).filter(Boolean))].join(", ") || "—" },
          { key: "b", header: "Sucursal", cell: (t) => branchLabel(bmap, t.branchId) },
          { key: "total", header: "Total", align: "right", sortable: true, cell: (t) => <span className={t.kind === "INCOME" ? "text-positive" : t.kind === "EXPENSE" ? "text-negative" : ""}>{formatMXN(t.total)}</span> },
          { key: "s", header: "Estado", cell: (t) => <StatusBadge group="TransactionStatus" value={t.status} /> },
        ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
