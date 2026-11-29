import { requirePage } from "@/server/context";
import { db } from "@/server/db";
import { Section, StatCard, DataTable } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { reportTransactions, financeScope } from "@/modules/finance/service";
import { periodFromParams } from "@/modules/finance/queries";
import { branchOptions, branchNameMap, branchLabel } from "@/server/services/lookups";
import { cashFlow, CASH_SIGN, type Kind } from "@/lib/finance";
import { formatMXN, dec, D, sum } from "@/lib/money";
import { monthRange, yearRange, MONTHS_ES } from "@/lib/dates";
import { label } from "@/lib/labels";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Flujo de efectivo" };

export default async function CashFlowPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const { start, end } = month ? monthRange(year, month) : yearRange(year);
  const branchFilter = sp.sucursal || undefined;
  const [txs, branches, bmap, accounts] = await Promise.all([
    reportTransactions(ctx, start, end, branchFilter),
    branchOptions(ctx, "finance:view"), branchNameMap(ctx.orgId),
    db.financialAccount.findMany({ where: { organizationId: ctx.orgId, ...(financeScope(ctx, branchFilter) as Prisma.FinancialAccountWhereInput) }, orderBy: { name: "asc" } }),
  ]);
  const cf = cashFlow(txs.map((t) => ({ kind: t.kind as Kind, total: t.total, affectsCash: t.affectsCash, accountId: t.accountId, counterAccountId: t.counterAccountId })));
  // Saldos de cuentas al cierre del periodo: saldo inicial + todos los movimientos aprobados hasta la fecha final
  const upToEnd = await db.financialTransaction.findMany({ where: { organizationId: ctx.orgId, status: "APPROVED", affectsCash: true, date: { lt: end }, OR: [{ accountId: { in: accounts.map((a) => a.id) } }, { counterAccountId: { in: accounts.map((a) => a.id) } }] }, select: { kind: true, total: true, accountId: true, counterAccountId: true, date: true } });
  const balances = accounts.map((a) => {
    let bal = a.openingDate < end ? dec(a.openingBalance) : new D(0);
    for (const t of upToEnd) {
      if (t.date < a.openingDate) continue;
      if (t.accountId === a.id) bal = bal.plus(dec(t.total).times(CASH_SIGN[t.kind as Kind]));
      if (t.counterAccountId === a.id && t.kind === "TRANSFER") bal = bal.plus(dec(t.total));
    }
    return { id: a.id, name: a.name, type: a.type, branchId: a.branchId, movement: cf.byAccount.get(a.id) ?? new D(0), balance: bal };
  });
  const byKind = Object.entries(txs.filter((t) => t.affectsCash && t.kind !== "TRANSFER").reduce<Record<string, ReturnType<typeof dec>>>((acc, t) => { acc[t.kind] = (acc[t.kind] ?? new D(0)).plus(dec(t.total).times(CASH_SIGN[t.kind as Kind])); return acc; }, {}));
  const periodLabel = month ? `${MONTHS_ES[month - 1]} ${year}` : `${year}`;
  return (
    <div className="space-y-6">
      <PeriodFilter branches={branches} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={`Entradas · ${periodLabel}`} value={formatMXN(cf.inflows)} tone="positive" />
        <StatCard label="Salidas" value={formatMXN(cf.outflows)} tone="negative" />
        <StatCard label="Flujo neto" value={formatMXN(cf.net)} tone={cf.net.isNegative() ? "negative" : "positive"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Por actividad" description="Clasificación: operación (ingresos, gastos, pagos y cobros de cuentas, anticipos), inversión (activos) y financiamiento (préstamos y movimientos de socios). Las transferencias entre cuentas propias no son entradas ni salidas de la empresa." flush>
          <table className="w-full text-sm">
            <thead><tr className="bg-canvas/60"><th className="px-4 py-2 text-left text-xs uppercase text-muted">Actividad</th><th className="px-4 py-2 text-right text-xs uppercase text-muted">Entradas</th><th className="px-4 py-2 text-right text-xs uppercase text-muted">Salidas</th><th className="px-4 py-2 text-right text-xs uppercase text-muted">Neto</th></tr></thead>
            <tbody>
              {([["OPERATING", "Operación"], ["INVESTING", "Inversión"], ["FINANCING", "Financiamiento"]] as const).map(([k, l]) => (
                <tr key={k} className="border-b border-border"><td className="px-4 py-2">{l}</td><td className="px-4 py-2 text-right tabular-nums">{formatMXN(cf.byClass[k].in)}</td><td className="px-4 py-2 text-right tabular-nums">{formatMXN(cf.byClass[k].out)}</td><td className="px-4 py-2 text-right font-medium tabular-nums">{formatMXN(cf.byClass[k].in.minus(cf.byClass[k].out))}</td></tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="Por tipo de movimiento" flush>
          <DataTable rows={byKind.map(([k, v]) => ({ id: k, k, v }))} empty={<p className="px-5 py-4 text-sm text-muted">Sin movimientos de efectivo.</p>} columns={[
            { key: "k", header: "Tipo", cell: (r) => label("TransactionKind", r.k) },
            { key: "v", header: "Neto", align: "right", cell: (r) => <span className={r.v.isNegative() ? "text-negative" : "text-positive"}>{formatMXN(r.v)}</span> },
          ]} />
        </Section>
      </div>
      <Section title="Cuentas de dinero" description="Saldo calculado = saldo inicial + movimientos aprobados con efecto en efectivo hasta el cierre del periodo." flush>
        <DataTable rows={balances} empty={<p className="px-5 py-4 text-sm text-muted">No hay cuentas registradas. Configúrelas en «Cuentas y catálogos».</p>} columns={[
          { key: "n", header: "Cuenta", cell: (a) => a.name },
          { key: "t", header: "Tipo", cell: (a) => label("AccountType", a.type) },
          { key: "b", header: "Ámbito", cell: (a) => branchLabel(bmap, a.branchId) },
          { key: "m", header: "Movimiento del periodo", align: "right", cell: (a) => formatMXN(a.movement) },
          { key: "s", header: "Saldo al cierre", align: "right", cell: (a) => <strong>{formatMXN(a.balance)}</strong> },
        ]} />
        <p className="px-5 py-3 text-right text-sm">Total disponible: <strong>{formatMXN(sum(balances.map((b) => b.balance)))}</strong></p>
      </Section>
    </div>
  );
}
