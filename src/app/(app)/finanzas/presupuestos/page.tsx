import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveBudgetAction } from "@/app/actions/finance";
import { financeScope } from "@/modules/finance/service";
import { branchOptions, branchNameMap, branchLabel, departmentOptions, defaultBranchValue } from "@/server/services/lookups";
import { formatMXN, sum } from "@/lib/money";
import { SYSTEM_YEARS, clampSystemYear } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Presupuestos" };

export default async function BudgetsPage() {
  const ctx = await requirePage("finance:view");
  const [rows, bopts, bmap, dopts] = await Promise.all([
    db.budget.findMany({ where: { organizationId: ctx.orgId, ...(financeScope(ctx) as Prisma.BudgetWhereInput) }, orderBy: [{ year: "desc" }, { name: "asc" }], include: { lines: { select: { amount: true } } } }),
    branchOptions(ctx, "finance:budget", { includeCorporate: true }), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Presupuestos por empresa, sucursal, departamento, categoría y mes. Una vez autorizados se comparan contra los resultados reales.</p>
        {can(ctx, "finance:budget") && <FormDialog title="Nuevo presupuesto" triggerLabel="Nuevo presupuesto" action={saveBudgetAction} redirectTo="/finanzas/presupuestos/" redirectWithId
          defaultValues={{ year: String(clampSystemYear(new Date().getUTCFullYear())), branchId: defaultBranchValue(ctx, "finance:budget") }}
          fields={[{ name: "name", label: "Nombre", required: true, full: true }, { name: "year", label: "Año", type: "select", required: true, options: SYSTEM_YEARS.map((y) => ({ value: String(y), label: String(y) })) }, { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true }, { name: "departmentId", label: "Departamento", type: "select", options: dopts, emptyLabel: "Todos" }, { name: "notes", label: "Notas", type: "textarea" }]} />}
      </div>
      <DataTable rows={rows} rowHref={(b) => `/finanzas/presupuestos/${b.id}`} empty={<EmptyState title="Sin presupuestos" description="Cree un presupuesto anual y capture los montos por categoría y mes." />} columns={[
        { key: "n", header: "Presupuesto", cell: (b) => b.name },
        { key: "y", header: "Año", cell: (b) => b.year },
        { key: "b", header: "Ámbito", cell: (b) => branchLabel(bmap, b.branchId) },
        { key: "t", header: "Total presupuestado", align: "right", cell: (b) => formatMXN(sum(b.lines.map((l) => l.amount))) },
        { key: "s", header: "Estado", cell: (b) => <StatusBadge group="BudgetStatus" value={b.status} /> },
      ]} />
    </Card>
  );
}
