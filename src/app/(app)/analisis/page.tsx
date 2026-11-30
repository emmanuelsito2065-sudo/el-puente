import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, EmptyState, DataTable } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { ExportCsvButton } from "@/components/shared/export-csv";
import { GroupedBars, TrendLines, HorizontalBars, INCOME, EXPENSE, CATEGORICAL } from "@/components/charts/charts";
import { reportLines, financeScope } from "@/modules/finance/service";
import { periodFromParams } from "@/modules/finance/queries";
import { branchOptions } from "@/server/services/lookups";
import { incomeStatement, plAmount, variationPct, budgetVsActual, type Kind, type Group, type PLLine } from "@/lib/finance";
import { formatMXN, formatPct, sum, D, type Dec } from "@/lib/money";
import { monthRange, yearRange, MONTHS_ES, MONTHS_SHORT_ES } from "@/lib/dates";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Análisis y rentabilidad" };

type Line = Awaited<ReturnType<typeof reportLines>>[number];
const toPL = (l: Line): PLLine => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable });

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("analytics:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const branchFilter = sp.sucursal || undefined;
  if (!can(ctx, "finance:view")) {
    return <div className="space-y-6"><PageHeader title="Análisis y rentabilidad" /><div className="card"><EmptyState title="El análisis financiero requiere permiso de consulta de Finanzas" /></div></div>;
  }
  const cur = month ? monthRange(year, month) : yearRange(year);
  const prev = month ? monthRange(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1) : yearRange(year - 1);
  const yoy = month ? monthRange(year - 1, month) : yearRange(year - 1);
  const [linesCur, linesPrev, linesYoy, linesYear, branches] = await Promise.all([
    reportLines(ctx, cur.start, cur.end, branchFilter), reportLines(ctx, prev.start, prev.end, branchFilter), reportLines(ctx, yoy.start, yoy.end, branchFilter),
    reportLines(ctx, yearRange(year).start, yearRange(year).end, branchFilter), branchOptions(ctx, "finance:view"),
  ]);
  const isCur = incomeStatement(linesCur.map(toPL));
  const isPrev = incomeStatement(linesPrev.map(toPL));
  const isYoy = incomeStatement(linesYoy.map(toPL));
  const exp = (ls: Line[]) => sum(ls.filter((l) => l.transaction.kind === "EXPENSE").map((l) => plAmount(toPL(l))));
  const adminCats = (ls: Line[]) => sum(ls.filter((l) => l.transaction.kind === "EXPENSE" && l.category?.statementGroup === "OPERATING_EXPENSE").map((l) => plAmount(toPL(l))));
  const periodLabel = month ? `${MONTHS_ES[month - 1]} ${year}` : `${year}`;
  const prevLabel = month ? "mes anterior" : "año anterior";

  const budgets = await db.budget.findMany({ where: { organizationId: ctx.orgId, year, status: { in: ["APPROVED", "CLOSED"] }, ...(financeScope(ctx, branchFilter) as Prisma.BudgetWhereInput) }, include: { lines: true } });
  const months = month ? [month] : Array.from({ length: 12 }, (_, i) => i + 1);
  const bva = budgetVsActual(
    budgets.flatMap((b) => b.lines.map((l) => ({ categoryId: l.categoryId, month: l.month, amount: l.amount }))),
    linesYear.filter((l) => l.categoryId).map((l) => ({ categoryId: l.categoryId!, month: l.transaction.date.getUTCMonth() + 1, amount: plAmount(toPL(l)) })), months,
  );
  const catNames = new Map((await db.financialCategory.findMany({ where: { organizationId: ctx.orgId } })).map((c) => [c.id, c]));
  const budgetExp = sum(bva.filter((r) => catNames.get(r.categoryId)?.kind === "EXPENSE").map((r) => r.budget));
  const actualExp = sum(bva.filter((r) => catNames.get(r.categoryId)?.kind === "EXPENSE").map((r) => r.actual));

  const kpis: { name: string; value: string; formula: string; compare?: string }[] = [
    { name: "Ingresos totales (netos)", value: formatMXN(isCur.netRevenue), formula: "Σ ingresos − devoluciones (sin IVA)", compare: `${formatPct(variationPct(isCur.netRevenue, isPrev.netRevenue))} vs ${prevLabel} · ${formatPct(variationPct(isCur.netRevenue, isYoy.netRevenue))} vs mismo periodo del año previo` },
    { name: "Gastos totales", value: formatMXN(exp(linesCur)), formula: "Σ gastos (base + IVA no acreditable)", compare: `${formatPct(variationPct(exp(linesCur), exp(linesPrev)))} vs ${prevLabel}` },
    { name: "Margen bruto", value: isCur.grossMarginPct ? formatPct(isCur.grossMarginPct) : "No calculable", formula: "(Ingresos netos − costo de ventas) ÷ ingresos netos; requiere costo de ventas registrado" },
    { name: "Resultado operativo", value: formatMXN(isCur.operatingResult), formula: "Ingresos netos − costo de ventas − gastos operativos", compare: `Margen operativo ${formatPct(isCur.operatingMarginPct)}` },
    { name: "Resultado neto estimado", value: formatMXN(isCur.netResult), formula: "Resultado operativo + otros ingresos − otros gastos − impuestos registrados", compare: `${formatPct(variationPct(isCur.netResult, isPrev.netResult))} vs ${prevLabel}` },
    { name: "Gastos administrativos/operativos", value: formatMXN(adminCats(linesCur)), formula: "Σ gastos con rubro «Gastos operativos»", compare: `${formatPct(variationPct(adminCats(linesCur), adminCats(linesPrev)))} vs ${prevLabel}` },
    { name: "Cumplimiento presupuestario (gastos)", value: budgetExp.isZero() ? "Sin presupuesto autorizado" : formatPct(actualExp.div(budgetExp).times(100)), formula: "Gasto real ÷ gasto presupuestado autorizado del periodo", compare: budgetExp.isZero() ? undefined : `Desviación ${formatMXN(actualExp.minus(budgetExp))}` },
  ];

  const byCat = new Map<string, Dec>();
  for (const l of linesCur.filter((x) => x.transaction.kind === "EXPENSE")) { const k = l.category?.name ?? "Sin categoría"; byCat.set(k, (byCat.get(k) ?? new D(0)).plus(plAmount(toPL(l)))); }
  const catData = [...byCat.entries()].sort((a, b) => b[1].cmp(a[1])).map(([label, v]) => ({ label, value: Number(v.toFixed(2)) }));
  const branchData = branches.map((b) => {
    const ls = linesCur.filter((l) => l.transaction.branchId === b.value);
    const is = incomeStatement(ls.map(toPL));
    return { sucursal: b.label, Ingresos: Number(is.netRevenue.toFixed(2)), Gastos: Number(exp(ls).toFixed(2)), resultado: is.netResult };
  });
  const monthly = MONTHS_SHORT_ES.map((m, i) => {
    const ls = linesYear.filter((l) => l.transaction.date.getUTCMonth() === i);
    const is = incomeStatement(ls.map(toPL));
    return { mes: m, Ingresos: Number(is.netRevenue.toFixed(2)), Gastos: Number(exp(ls).toFixed(2)), "Resultado operativo": Number(is.operatingResult.toFixed(2)) };
  });
  const deviations = bva.filter((r) => !r.budget.isZero()).map((r) => ({ id: r.categoryId, cat: catNames.get(r.categoryId), ...r })).sort((a, b) => b.variance.abs().cmp(a.variance.abs())).slice(0, 10);

  return (
    <div className="space-y-6">
      <PageHeader title="Análisis y rentabilidad" description={`Interpretación de resultados · ${periodLabel}. Las variaciones describen cambios; no implican causalidad.`}
        actions={<>{can(ctx, "analytics:export") && <ExportCsvButton filename={`indicadores-${periodLabel}.csv`} rows={[["Indicador", "Valor", "Fórmula", "Comparación"], ...kpis.map((k) => [k.name, k.value, k.formula, k.compare ?? ""])]} />}<PeriodFilter branches={branches} /></>} />
      {linesCur.length === 0 && <div className="card"><EmptyState title={`Sin movimientos aprobados en ${periodLabel}`} description="Los indicadores se calculan exclusivamente con movimientos financieros aprobados." /></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.name} className="card p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{k.name}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{k.value}</p>
            {k.compare && <p className="mt-1 text-xs text-ink">{k.compare}</p>}
            <p className="mt-2 border-t border-border pt-2 text-[11px] text-muted">Fórmula: {k.formula}. Fuente: movimientos aprobados en Finanzas. Periodo: {periodLabel}.</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={`Evolución mensual · ${year}`}><TrendLines data={monthly} xKey="mes" series={[{ key: "Ingresos", label: "Ingresos netos", color: INCOME }, { key: "Gastos", label: "Gastos", color: EXPENSE }, { key: "Resultado operativo", label: "Resultado operativo", color: CATEGORICAL[0]! }]} /></Section>
        <Section title={`Ingresos y gastos por sucursal · ${periodLabel}`}><GroupedBars data={branchData.map(({ resultado: _r, ...rest }) => rest)} xKey="sucursal" series={[{ key: "Ingresos", label: "Ingresos", color: INCOME }, { key: "Gastos", label: "Gastos", color: EXPENSE }]} /></Section>
        <Section title={`Gastos por categoría · ${periodLabel}`}>{catData.length ? <HorizontalBars data={catData} color={EXPENSE} /> : <EmptyState title="Sin gastos" />}</Section>
        <Section title="Desviaciones presupuestarias principales" flush>
          <DataTable rows={deviations} empty={<p className="px-5 py-4 text-sm text-muted">Sin presupuesto autorizado para comparar.</p>} columns={[
            { key: "c", header: "Categoría", cell: (r) => r.cat?.name ?? "—" }, { key: "b", header: "Presupuesto", align: "right", cell: (r) => formatMXN(r.budget) },
            { key: "a", header: "Real", align: "right", cell: (r) => formatMXN(r.actual) },
            { key: "v", header: "Desviación", align: "right", cell: (r) => { const bad = r.cat?.kind === "EXPENSE" ? r.variance.isPositive() : r.variance.isNegative(); return <span className={bad ? "text-negative" : "text-positive"}>{formatMXN(r.variance)}</span>; } },
            { key: "p", header: "Ejecución", align: "right", cell: (r) => formatPct(r.executionPct) },
          ]} />
        </Section>
      </div>
      <Section title="Resultado por sucursal (tabla)" flush>
        <DataTable rows={branchData.map((b) => ({ ...b, id: b.sucursal }))} empty={null} columns={[
          { key: "s", header: "Sucursal", cell: (b) => b.sucursal }, { key: "i", header: "Ingresos netos", align: "right", cell: (b) => formatMXN(b.Ingresos.toFixed(2)) },
          { key: "g", header: "Gastos", align: "right", cell: (b) => formatMXN(b.Gastos.toFixed(2)) }, { key: "r", header: "Resultado neto estimado", align: "right", cell: (b) => <span className={b.resultado.isNegative() ? "text-negative" : ""}>{formatMXN(b.resultado)}</span> },
        ]} />
      </Section>
    </div>
  );
}
