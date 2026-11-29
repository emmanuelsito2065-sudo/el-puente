import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, StatusBadge, DataTable } from "@/components/shared/page";
import { ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { BudgetGrid } from "./budget-grid";
import { saveBudgetLinesAction, decideBudgetAction } from "@/app/actions/finance";
import { reportLines } from "@/modules/finance/service";
import { branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { budgetVsActual, plAmount, type Kind, type Group } from "@/lib/finance";
import { formatMXN, formatPct } from "@/lib/money";
import { yearRange, formatDateTime, MONTHS_ES } from "@/lib/dates";

export default async function BudgetDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ hasta?: string }> }) {
  const ctx = await requirePage("finance:view");
  const { id } = await params;
  const sp = await searchParams;
  const b = await db.budget.findFirst({ where: { id, organizationId: ctx.orgId }, include: { lines: true } });
  if (!b || !can(ctx, "finance:view", b.branchId)) notFound();
  const [cats, bmap, umap] = await Promise.all([
    db.financialCategory.findMany({ where: { organizationId: ctx.orgId, OR: [{ isActive: true }, { budgetLines: { some: { budgetId: b.id } } }] }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    branchNameMap(ctx.orgId), userNameMap(ctx.orgId),
  ]);
  const { start, end } = yearRange(b.year);
  // Real del ámbito del presupuesto: la sucursal del presupuesto o toda la empresa (consolidado)
  const actualLines = await reportLines(ctx, start, end, b.branchId ?? null);
  const actual = actualLines.filter((l) => l.categoryId).map((l) => ({ categoryId: l.categoryId!, month: l.transaction.date.getUTCMonth() + 1, amount: plAmount({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable }) }));
  const upTo = Math.min(12, Math.max(1, Number(sp.hasta) || (new Date().getUTCFullYear() === b.year ? new Date().getUTCMonth() + 1 : 12)));
  const months = Array.from({ length: upTo }, (_, i) => i + 1);
  const comparison = budgetVsActual(b.lines.map((l) => ({ categoryId: l.categoryId, month: l.month, amount: l.amount })), actual, months);
  const catName = new Map(cats.map((c) => [c.id, c]));
  const initial = Object.fromEntries(b.lines.map((l) => [`${l.categoryId}:${l.month}`, l.amount.toFixed(2)]));
  const editable = b.status === "DRAFT" && can(ctx, "finance:budget", b.branchId);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/finanzas/presupuestos", label: "Presupuestos" }} title={`${b.name} · ${b.year}`} description={`${branchLabel(bmap, b.branchId)}${b.approvedAt ? ` · Autorizado por ${b.approvedById ? umap.get(b.approvedById) : ""} el ${formatDateTime(b.approvedAt)}` : ""}`}
        actions={
          <>
            <StatusBadge group="BudgetStatus" value={b.status} />
            {b.status === "DRAFT" && can(ctx, "finance:approve", b.branchId) && b.createdById !== ctx.user.id && <ConfirmAction action={decideBudgetAction} payload={{ id: b.id, status: "APPROVED" }} label="Autorizar" variant="primary" title="Autorizar presupuesto" message="Una vez autorizado no podrá modificarse y servirá de referencia para el control presupuestario." reason />}
            {b.status === "DRAFT" && b.createdById === ctx.user.id && <span className="text-xs text-muted">Debe autorizarlo otro usuario.</span>}
            {b.status === "APPROVED" && can(ctx, "finance:approve", b.branchId) && <ConfirmAction action={decideBudgetAction} payload={{ id: b.id, status: "DRAFT" }} label="Regresar a borrador" title="Reabrir presupuesto" message="Permitirá modificarlo; deberá autorizarse de nuevo." reason />}
            {b.status === "APPROVED" && can(ctx, "finance:budget", b.branchId) && <ConfirmAction action={decideBudgetAction} payload={{ id: b.id, status: "CLOSED" }} label="Cerrar" title="Cerrar presupuesto" message="El presupuesto quedará cerrado (solo consulta)." />}
          </>
        } />
      <Section title={editable ? "Captura del presupuesto" : "Presupuesto por categoría y mes"} flush>
        <BudgetGrid budgetId={b.id} categories={cats.map((c) => ({ id: c.id, name: c.name, kind: c.kind }))} initial={initial} editable={editable} action={saveBudgetLinesAction} />
      </Section>
      <Section title={`Presupuesto frente a resultados reales (enero a ${MONTHS_ES[upTo - 1]!.toLowerCase()} ${b.year})`} description="Real = movimientos aprobados del mismo ámbito, sin IVA (más IVA no acreditable en gastos). Variación = real − presupuesto." flush>
        <DataTable rows={comparison.map((c) => ({ ...c, id: c.categoryId }))} empty={<p className="px-5 py-4 text-sm text-muted">Sin datos para comparar.</p>} columns={[
          { key: "c", header: "Categoría", cell: (r) => catName.get(r.categoryId)?.name ?? "—" },
          { key: "k", header: "Tipo", cell: (r) => (catName.get(r.categoryId)?.kind === "INCOME" ? "Ingreso" : "Gasto") },
          { key: "b", header: "Presupuesto", align: "right", cell: (r) => formatMXN(r.budget) },
          { key: "a", header: "Real", align: "right", cell: (r) => formatMXN(r.actual) },
          { key: "v", header: "Variación", align: "right", cell: (r) => { const bad = catName.get(r.categoryId)?.kind === "EXPENSE" ? r.variance.isPositive() : r.variance.isNegative(); return <span className={r.variance.isZero() ? "" : bad ? "text-negative" : "text-positive"}>{formatMXN(r.variance)}</span>; } },
          { key: "p", header: "Ejecución", align: "right", cell: (r) => formatPct(r.executionPct) },
        ]} />
      </Section>
      <Section title="Historial"><HistoryPanel entityType="Budget" entityId={b.id} orgId={ctx.orgId} /></Section>
    </div>
  );
}
