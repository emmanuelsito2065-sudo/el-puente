import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Section } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { ExportCsvButton } from "@/components/shared/export-csv";
import { reportLines } from "@/modules/finance/service";
import { periodFromParams } from "@/modules/finance/queries";
import { branchOptions } from "@/server/services/lookups";
import { incomeStatement, type IncomeStatement, type Kind, type Group } from "@/lib/finance";
import { formatMXN, formatPct, type Dec } from "@/lib/money";
import { monthRange, yearRange, MONTHS_ES } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Estado de resultados" };

const ROWS: { key: keyof IncomeStatement; label: string; strong?: boolean; sign?: string }[] = [
  { key: "revenue", label: "Ingresos" },
  { key: "returns", label: "(−) Devoluciones y ajustes", sign: "-" },
  { key: "netRevenue", label: "Ingresos netos", strong: true },
  { key: "costOfSales", label: "(−) Costo de ventas", sign: "-" },
  { key: "grossProfit", label: "Utilidad bruta", strong: true },
  { key: "operatingExpenses", label: "(−) Gastos operativos", sign: "-" },
  { key: "operatingResult", label: "Resultado operativo", strong: true },
  { key: "otherIncome", label: "(+) Otros ingresos" },
  { key: "otherExpenses", label: "(−) Otros gastos", sign: "-" },
  { key: "incomeTax", label: "(−) Impuestos sobre la utilidad", sign: "-" },
  { key: "netResult", label: "Resultado neto estimado", strong: true },
];

export default async function IncomeStatementPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const { start, end } = month ? monthRange(year, month) : yearRange(year);
  const branches = await branchOptions(ctx, "finance:view");
  const branchFilter = sp.sucursal || undefined;
  const lines = await reportLines(ctx, start, end, branchFilter);
  const toPL = (ls: typeof lines) => ls.map((l) => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable }));
  const total = incomeStatement(toPL(lines));
  const consolidated = !branchFilter && !ctx.activeBranchId;
  const perBranch = consolidated ? branches.map((b) => ({ id: b.value, label: b.label, is: incomeStatement(toPL(lines.filter((l) => l.transaction.branchId === b.value))) })) : [];
  const corporate = consolidated ? incomeStatement(toPL(lines.filter((l) => l.transaction.branchId === null))) : null;
  const cols = [...perBranch.map((p) => ({ label: p.label, is: p.is })), ...(corporate && lines.some((l) => !l.transaction.branchId) ? [{ label: "Corporativo", is: corporate }] : []), { label: consolidated ? "Consolidado" : "Total", is: total }];
  const val = (is: IncomeStatement, k: keyof IncomeStatement) => {
    const v = is[k] as Dec | null;
    if (k === "grossProfit" && v === null) return <span className="text-xs text-muted">No calculable</span>;
    return formatMXN(v);
  };
  const periodLabel = month ? `${MONTHS_ES[month - 1]} ${year}` : `${year}`;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodFilter branches={branches} />
        {can(ctx, "finance:export") && <ExportCsvButton filename={`estado-resultados-${periodLabel}.csv`} rows={[["Concepto", ...cols.map((c) => c.label)], ...ROWS.map((r) => [r.label, ...cols.map((c) => { const v = c.is[r.key] as Dec | null; return v === null ? "No calculable" : v.toFixed(2); })])]} />}
      </div>
      <Section title={`Estado de resultados · ${periodLabel}`} description="Base devengada: movimientos aprobados por su fecha. Importes sin IVA trasladado; el IVA no acreditable se incluye en el gasto. Resultado estimado con fines administrativos." flush>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-canvas/60"><th className="px-4 py-2 text-left text-xs uppercase text-muted">Concepto</th>{cols.map((c) => <th key={c.label} className="px-4 py-2 text-right text-xs uppercase text-muted">{c.label}</th>)}</tr></thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.key} className={cn("border-b border-border", r.strong && "bg-canvas/40 font-semibold")}>
                  <td className="px-4 py-2">{r.label}</td>
                  {cols.map((c) => <td key={c.label} className={cn("px-4 py-2 text-right tabular-nums", r.key === "netResult" && ((c.is.netResult as Dec).isNegative() ? "text-negative" : "text-positive"))}>{val(c.is, r.key)}</td>)}
                </tr>
              ))}
              <tr className="border-b border-border text-muted"><td className="px-4 py-2">Margen bruto</td>{cols.map((c) => <td key={c.label} className="px-4 py-2 text-right">{formatPct(c.is.grossMarginPct)}</td>)}</tr>
              <tr className="text-muted"><td className="px-4 py-2">Margen operativo</td>{cols.map((c) => <td key={c.label} className="px-4 py-2 text-right">{formatPct(c.is.operatingMarginPct)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </Section>
      {total.warnings.length > 0 && (
        <div className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <p className="font-medium">Información insuficiente para algunos rubros:</p>
          <ul className="mt-1 list-disc pl-5">{total.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <p className="text-xs text-muted">Fórmulas: Ingresos netos = Ingresos − Devoluciones. Utilidad bruta = Ingresos netos − Costo de ventas (solo si existe costo de ventas registrado). Resultado operativo = Ingresos netos − Costo de ventas − Gastos operativos. Resultado neto = Resultado operativo + Otros ingresos − Otros gastos − Impuestos. Préstamos, aportaciones, retiros, transferencias, compras de activo, anticipos y pagos de cuentas no forman parte del estado de resultados.</p>
    </div>
  );
}
