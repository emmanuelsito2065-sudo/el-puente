import Link from "next/link";
import { AlertTriangle, AlertOctagon, Info } from "lucide-react";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { PageHeader, StatCard, Section, EmptyState, StatusBadge } from "@/components/shared/page";
import { PeriodFilter } from "@/components/shared/period-filter";
import { GroupedBars, TrendLines, HorizontalBars, INCOME, EXPENSE, CATEGORICAL } from "@/components/charts/charts";
import { dashboardData } from "@/modules/dashboard/service";
import { calendarFeed } from "@/modules/work/calendar-feed";
import { periodFromParams } from "@/modules/finance/queries";
import { branchNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatMXN, dec } from "@/lib/money";
import { formatDate, formatDateTime, MONTHS_ES, addDays, localDateString } from "@/lib/dates";
import { salesChart } from "@/modules/dashboard/sales";
import { normalizeSalesRange, SALES_GROUPS, SALES_MIN_DATE, SALES_MAX_DATE } from "@/lib/sales-series";

export const metadata = { title: "Panel ejecutivo" };

type Fin = { revenue: string; expenses: string; net: string; warnings: string[]; hasData: boolean };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("dashboard:view");
  const sp = await searchParams;
  const { year, month } = periodFromParams(sp);
  const [d, bmap, tz] = await Promise.all([dashboardData(ctx, year, month), branchNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId)]);
  const salesRange = normalizeSalesRange({ from: sp.ventas_desde, to: sp.ventas_hasta, group: sp.ventas_por }, localDateString(new Date(), tz));
  const sales = await salesChart(ctx, salesRange);
  const upcoming = can(ctx, "calendar:view") ? (await calendarFeed(ctx, new Date(), addDays(new Date(), 7))).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 8) : [];
  const fin = d.finance as Fin | undefined;
  const period = month ? `${MONTHS_ES[month - 1]} ${year}` : `${year}`;
  const scopeLabel = ctx.activeBranchId ? bmap.get(ctx.activeBranchId) : "Toda la empresa";
  const objectives = (d.objectives as { id: string; title: string; pct: number; status: string; dueDate: Date }[] | undefined) ?? [];
  const alerts = d.alerts as { level: string; text: string; href: string }[];
  const monthly = d.monthly as Record<string, string | number>[] | undefined;
  const hasMonthly = monthly?.some((m) => Number(m.Ingresos) || Number(m.Gastos));
  return (
    <div className="space-y-6">
      <PageHeader title="Panel ejecutivo" description={`${scopeLabel} · ${period}. Todas las cifras provienen de registros aprobados en el sistema.`} actions={<PeriodFilter />} />

      {alerts.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {alerts.map((a) => {
            const Icon = a.level === "critical" ? AlertOctagon : a.level === "warning" ? AlertTriangle : Info;
            const cls = a.level === "critical" ? "border-negative/30 bg-negative-soft text-negative" : a.level === "warning" ? "border-warning/30 bg-warning-soft text-warning" : "border-info/30 bg-info-soft text-info";
            return <Link key={a.text} href={a.href} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:opacity-90 ${cls}`}><Icon className="h-4 w-4 shrink-0" /><span className="font-medium">{a.level === "critical" ? "Crítico" : a.level === "warning" ? "Atención" : "Aviso"}:</span> {a.text}</Link>;
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {d.branches !== undefined && <StatCard label="Sucursales activas" value={String(d.branches)} href="/empresa" />}
        {d.activeEmployees !== undefined && <StatCard label="Personal activo" value={String(d.activeEmployees)} href="/rh" />}
        {d.openVacancies !== undefined && <StatCard label="Vacantes abiertas" value={String(d.openVacancies)} href="/reclutamiento" />}
        {d.pendingTasks !== undefined && <StatCard label="Tareas pendientes" value={String(d.pendingTasks)} hint={`${d.overdueTasks} vencidas`} tone={Number(d.overdueTasks) ? "warning" : "neutral"} href="/tareas" />}
        {d.pendingMaintenance !== undefined && <StatCard label="Mantenimiento pendiente" value={String(d.pendingMaintenance)} href="/mantenimiento" />}
        {objectives.length > 0 && <StatCard label="Avance de objetivos" value={`${Math.round(objectives.reduce((t, o) => t + o.pct, 0) / objectives.length)}%`} tone="brand" href="/estrategia" />}
      </div>

      {fin && (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard label={`Ingresos netos · ${period}`} value={formatMXN(fin.revenue)} tone="positive" hint="Sin IVA" href="/finanzas/resultados" />
            <StatCard label={`Gastos · ${period}`} value={formatMXN(fin.expenses)} tone="negative" hint="Incluye IVA no acreditable" href="/finanzas/movimientos?tipo=EXPENSE" />
            <StatCard label="Resultado financiero estimado" value={formatMXN(fin.net)} tone={dec(fin.net).isNegative() ? "negative" : "positive"} hint={`Pendientes de aprobación: ${d.pendingApprovals} · Por pagar vencido: ${formatMXN(d.overduePayables as string)}`} href="/finanzas" />
          </div>
          {fin.hasData && fin.warnings.length > 0 && <p className="text-xs text-warning">{fin.warnings[0]}</p>}
          <Section title="Ventas" description={`${scopeLabel} · ventas aprobadas registradas en Finanzas (categorías «Ingresos por ventas» y «Ventas de mayoreo»), sin IVA.`}>
            <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
              {Object.entries(sp).filter(([k]) => !k.startsWith("ventas_")).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
              <label className="text-sm"><span className="mb-1 block text-xs text-muted">Del día</span><input type="date" name="ventas_desde" defaultValue={salesRange.from} min={SALES_MIN_DATE} max={SALES_MAX_DATE} className="input-base w-auto" /></label>
              <label className="text-sm"><span className="mb-1 block text-xs text-muted">Al día</span><input type="date" name="ventas_hasta" defaultValue={salesRange.to} min={SALES_MIN_DATE} max={SALES_MAX_DATE} className="input-base w-auto" /></label>
              <label className="text-sm"><span className="mb-1 block text-xs text-muted">Ver por</span>
                <select name="ventas_por" defaultValue={salesRange.group} className="input-base w-auto">{SALES_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select>
              </label>
              <button type="submit" className="inline-flex h-9 items-center rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-700">Ver ventas</button>
              {sales?.hasData ? <p className="ml-auto text-sm">Total del periodo: <b className="tabular-nums">{formatMXN(sales.total)}</b></p> : null}
            </form>
            {salesRange.error ? <p className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">{salesRange.error}</p>
              : sales?.hasData ? <GroupedBars data={sales.buckets.map((b) => ({ periodo: b.label, Ventas: Number(b.total) }))} xKey="periodo" series={[{ key: "Ventas", label: "Ventas", color: INCOME }]} xInterval="preserveStartEnd" height={300} />
              : <EmptyState title="Sin ventas registradas en este periodo" description="Las ventas se registran en Finanzas como ingresos en las categorías de ventas y deben estar aprobadas." />}
          </Section>
          <div className="grid gap-6 xl:grid-cols-2">
            <Section title={`Ingresos y gastos por mes · ${year}`} description="Base devengada, sin IVA trasladado.">
              {hasMonthly ? <GroupedBars data={monthly!} xKey="mes" series={[{ key: "Ingresos", label: "Ingresos", color: INCOME }, { key: "Gastos", label: "Gastos", color: EXPENSE }]} /> : <EmptyState title="Sin movimientos aprobados en el año" description="Registre ingresos y gastos en Finanzas para ver la evolución." />}
            </Section>
            <Section title={`Evolución del resultado · ${year}`}>
              {hasMonthly ? <TrendLines data={monthly!} xKey="mes" series={[{ key: "Resultado", label: "Resultado mensual", color: CATEGORICAL[0]! }]} /> : <EmptyState title="Sin datos" />}
            </Section>
            {d.branchComparison !== undefined && (
              <Section title={`Comparación de sucursales · ${period}`}>
                {(d.branchComparison as Record<string, number | string>[]).some((b) => Number(b.Ingresos) || Number(b.Gastos)) ? <GroupedBars data={d.branchComparison as Record<string, string | number>[]} xKey="sucursal" series={[{ key: "Ingresos", label: "Ingresos", color: INCOME }, { key: "Gastos", label: "Gastos", color: EXPENSE }]} /> : <EmptyState title="Sin movimientos por sucursal en el periodo" />}
              </Section>
            )}
            <Section title={`Distribución de gastos · ${period}`}>
              {(d.expenseByCategory as { label: string; value: number }[]).length ? <HorizontalBars data={d.expenseByCategory as { label: string; value: number }[]} color={EXPENSE} /> : <EmptyState title="Sin gastos en el periodo" />}
            </Section>
            <Section title={`Presupuesto frente a ejecución (gastos) · ${year}`}>
              {d.budgetVsActual ? <GroupedBars data={d.budgetVsActual as Record<string, string | number>[]} xKey="mes" series={[{ key: "Presupuesto", label: "Presupuesto autorizado", color: CATEGORICAL[0]! }, { key: "Ejecutado", label: "Ejecutado", color: CATEGORICAL[1]! }]} /> : <EmptyState title="No hay presupuestos autorizados para este año" description="Cree y autorice un presupuesto en Finanzas › Presupuestos." />}
            </Section>
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {objectives.length > 0 && (
          <Section title="Objetivos empresariales" flush>
            <ul className="divide-y divide-border">
              {objectives.map((o) => (
                <li key={o.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2"><Link href={`/estrategia/objetivos/${o.id}`} className="text-sm font-medium hover:text-brand">{o.title}</Link><StatusBadge group="ObjectiveStatus" value={o.status} /></div>
                  <div className="mt-1.5 flex items-center gap-2"><div className="h-1.5 flex-1 rounded bg-canvas"><div className="h-1.5 rounded bg-brand" style={{ width: `${o.pct}%` }} /></div><span className="w-10 text-right text-xs tabular-nums">{o.pct.toFixed(0)}%</span></div>
                  <p className="mt-0.5 text-xs text-muted">Fecha límite {formatDate(o.dueDate)}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {can(ctx, "calendar:view") && (
          <Section title="Próximos 7 días" flush actions={<Link href="/calendario" className="text-sm text-brand hover:underline">Calendario</Link>}>
            {upcoming.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin eventos próximos.</p> : (
              <ul className="divide-y divide-border">{upcoming.map((e) => <li key={e.id}><Link href={e.url} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: e.color }} /><span className="min-w-0 flex-1 truncate text-sm">{e.title}</span><span className="shrink-0 text-xs text-muted">{e.allDay ? formatDate(e.start) : formatDateTime(e.start, tz)}</span></Link></li>)}</ul>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}
