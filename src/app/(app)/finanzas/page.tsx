import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { StatCard, Section, DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { TransactionFormDialog } from "./transaction-form";
import { saveTransactionAction } from "@/app/actions/finance";
import { financeScope, reportLines, reportTransactions } from "@/modules/finance/service";
import { financeFormData, periodFromParams } from "@/modules/finance/queries";
import { incomeStatement, cashFlow, type Kind, type Group } from "@/lib/finance";
import { formatMXN, sum, dec } from "@/lib/money";
import { monthRange, yearRange, formatDate, MONTHS_ES } from "@/lib/dates";
import { label } from "@/lib/labels";
import { branchNameMap, branchLabel } from "@/server/services/lookups";

export const metadata = { title: "Finanzas" };

export default async function FinanceHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const { start, end } = month ? monthRange(year, month) : yearRange(year);
  const [lines, txs, pending, overdue, bmap, formData] = await Promise.all([
    reportLines(ctx, start, end),
    reportTransactions(ctx, start, end),
    db.financialTransaction.findMany({ where: { organizationId: ctx.orgId, status: "PENDING_APPROVAL", ...financeScope(ctx) }, orderBy: { createdAt: "asc" }, take: 10 }),
    db.financialObligation.findMany({ where: { organizationId: ctx.orgId, status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: new Date() }, ...(financeScope(ctx) as object) }, orderBy: { dueDate: "asc" }, take: 10 }),
    branchNameMap(ctx.orgId),
    can(ctx, "finance:create") ? financeFormData(ctx) : Promise.resolve(null),
  ]);
  const is = incomeStatement(lines.map((l) => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable })));
  const cf = cashFlow(txs.map((t) => ({ kind: t.kind as Kind, total: t.total, affectsCash: t.affectsCash, accountId: t.accountId, counterAccountId: t.counterAccountId })));
  const expenses = sum(lines.filter((l) => l.transaction.kind === "EXPENSE").map((l) => l.base));
  const periodLabel = month ? `${MONTHS_ES[month - 1]} ${year}` : `Año ${year}`;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodFilter />
        {formData && <TransactionFormDialog action={saveTransactionAction} defaults={{ branchId: ctx.activeBranchId ?? "" }} {...formData} />}
      </div>
      {lines.length === 0 && txs.length === 0 ? (
        <div className="card"><EmptyState title={`Sin movimientos aprobados en ${periodLabel}`} description="Registre ingresos, gastos y demás movimientos. Primero configure sus cuentas de dinero en «Cuentas y catálogos»." /></div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label={`Ingresos netos · ${periodLabel}`} value={formatMXN(is.netRevenue)} tone="positive" hint="Sin IVA, después de devoluciones" />
          <StatCard label="Gastos y costos" value={formatMXN(is.costOfSales.plus(is.operatingExpenses).plus(is.otherExpenses))} tone="negative" hint={`Base sin IVA acreditable: ${formatMXN(expenses)}`} />
          <StatCard label="Resultado neto estimado" value={formatMXN(is.netResult)} tone={is.netResult.isNegative() ? "negative" : "positive"} hint={is.hasIncomeTax ? "Después de impuestos registrados" : "Antes de impuestos"} href="/finanzas/resultados" />
          <StatCard label="Flujo de efectivo neto" value={formatMXN(cf.net)} tone={cf.net.isNegative() ? "negative" : "positive"} hint={`Entradas ${formatMXN(cf.inflows)} · Salidas ${formatMXN(cf.outflows)}`} href="/finanzas/flujo" />
        </div>
      )}
      {is.warnings.length > 0 && lines.length > 0 && <div className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning"><ul className="list-disc pl-5">{is.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Pendientes de aprobación" flush actions={<Link href="/finanzas/movimientos?estado=PENDING_APPROVAL" className="text-sm text-brand hover:underline">Ver todos</Link>}>
          <DataTable rows={pending} rowHref={(t) => `/finanzas/movimientos/${t.id}`} empty={<p className="px-5 py-4 text-sm text-muted">No hay movimientos pendientes.</p>} columns={[
            { key: "f", header: "Folio", cell: (t) => t.folio },
            { key: "c", header: "Concepto", cell: (t) => t.concept },
            { key: "k", header: "Tipo", cell: (t) => label("TransactionKind", t.kind) },
            { key: "t", header: "Total", align: "right", cell: (t) => formatMXN(t.total) },
          ]} />
        </Section>
        <Section title="Cuentas vencidas" flush actions={<Link href="/finanzas/cuentas?vencidas=1" className="text-sm text-brand hover:underline">Ver todas</Link>}>
          <DataTable rows={overdue} empty={<p className="px-5 py-4 text-sm text-muted">No hay cuentas vencidas.</p>} columns={[
            { key: "d", header: "Tipo", cell: (o) => <StatusBadge group="ObligationDirection" value={o.direction} /> },
            { key: "c", header: "Contraparte", cell: (o) => o.counterpartyName },
            { key: "v", header: "Vencimiento", cell: (o) => <span className="text-negative">{formatDate(o.dueDate)}</span> },
            { key: "b", header: "Sucursal", cell: (o) => branchLabel(bmap, o.branchId) },
            { key: "s", header: "Saldo", align: "right", cell: (o) => formatMXN(dec(o.totalAmount).minus(dec(o.paidAmount))) },
          ]} />
        </Section>
      </div>
    </div>
  );
}
