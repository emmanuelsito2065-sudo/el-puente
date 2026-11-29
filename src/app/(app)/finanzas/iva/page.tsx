import { requirePage } from "@/server/context";
import { Section, StatCard, DataTable } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { reportLines } from "@/modules/finance/service";
import { periodFromParams } from "@/modules/finance/queries";
import { branchOptions } from "@/server/services/lookups";
import { vatSummary, type Kind, type Group } from "@/lib/finance";
import { formatMXN, sum, D } from "@/lib/money";
import { monthRange, yearRange, MONTHS_ES } from "@/lib/dates";
import { label } from "@/lib/labels";

export const metadata = { title: "IVA" };

export default async function VatPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const { start, end } = month ? monthRange(year, month) : yearRange(year);
  const branchFilter = sp.sucursal || undefined;
  const [lines, branches] = await Promise.all([reportLines(ctx, start, end, branchFilter), branchOptions(ctx, "finance:view")]);
  const pl = lines.filter((l) => l.transaction.kind === "INCOME" || l.transaction.kind === "EXPENSE");
  const v = vatSummary(pl.map((l) => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable, hasInvoice: l.transaction.hasInvoice })));
  const byTreatment = ["TAXED", "ZERO_RATE", "EXEMPT", "NOT_SUBJECT"].flatMap((t) => (["INCOME", "EXPENSE"] as const).map((k) => {
    const ls = pl.filter((l) => l.taxTreatment === t && l.transaction.kind === k);
    return { id: `${t}-${k}`, t, k, base: sum(ls.map((l) => l.base)), tax: sum(ls.map((l) => l.taxAmount)), n: ls.length };
  })).filter((r) => r.n > 0);
  const periodLabel = month ? `${MONTHS_ES[month - 1]} ${year}` : `${year}`;
  return (
    <div className="space-y-6">
      <PeriodFilter branches={branches} />
      <div className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">Resumen administrativo estimado a partir de los movimientos registrados. No constituye una determinación ni declaración fiscal; valídelo con su contador.</div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <StatCard label={`IVA trasladado · ${periodLabel}`} value={formatMXN(v.transferred)} />
        <StatCard label="IVA acreditable (con CFDI)" value={formatMXN(v.creditable)} />
        <StatCard label="IVA no acreditable" value={formatMXN(v.nonCreditable)} hint="Incluido como gasto" />
        <StatCard label="Saldo estimado" value={formatMXN(v.estimatedBalance)} tone={v.estimatedBalance.gt(new D(0)) ? "warning" : "positive"} hint={v.estimatedBalance.isNegative() ? "Saldo a favor estimado" : "Por pagar estimado"} />
      </div>
      <Section title="Bases por tratamiento" flush>
        <DataTable rows={byTreatment} empty={<p className="px-5 py-4 text-sm text-muted">Sin operaciones en el periodo.</p>} columns={[
          { key: "k", header: "Operación", cell: (r) => (r.k === "INCOME" ? "Ingresos" : "Gastos") },
          { key: "t", header: "Tratamiento", cell: (r) => label("TaxTreatment", r.t) },
          { key: "n", header: "Partidas", align: "right", cell: (r) => r.n },
          { key: "b", header: "Base", align: "right", cell: (r) => formatMXN(r.base) },
          { key: "x", header: "IVA", align: "right", cell: (r) => formatMXN(r.tax) },
        ]} />
      </Section>
    </div>
  );
}
