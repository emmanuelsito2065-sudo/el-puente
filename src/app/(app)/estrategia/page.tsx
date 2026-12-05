import Link from "next/link";
import { requirePage } from "@/server/context";
import { branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { StatCard, Section, EmptyState, StatusBadge } from "@/components/shared/page";
import { objectiveProgress } from "@/modules/strategy/service";
import { formatDate } from "@/lib/dates";
import { userNameMap } from "@/server/services/lookups";
import { PdfButton } from "@/components/shared/pdf-button";

export const metadata = { title: "Estrategia" };

export default async function StrategyHome() {
  const ctx = await requirePage("strategy:view");
  const scope = branchScope(ctx, "strategy:view", { corporateVisible: true });
  const [objectives, plans, risks, umap] = await Promise.all([
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...scope }, include: { children: { select: { id: true } } }, orderBy: { dueDate: "asc" } }),
    db.actionPlan.groupBy({ by: ["status"], where: { organizationId: ctx.orgId, ...scope }, _count: true }),
    db.risk.findMany({ where: { organizationId: ctx.orgId, status: { not: "CLOSED" }, ...scope } }),
    userNameMap(ctx.orgId),
  ]);
  const active = objectives.filter((o) => o.status !== "CANCELLED");
  const avg = active.length ? active.reduce((t, o) => t + objectiveProgress(o.baselineValue, o.targetValue, o.currentValue), 0) / active.length : null;
  const atRisk = active.filter((o) => ["AT_RISK", "OFF_TRACK"].includes(o.status) || (o.dueDate < new Date() && o.status !== "ACHIEVED")).length;
  const highRisks = risks.filter((r) => r.probability * r.impact >= 15).length;
  const strategic = active.filter((o) => !o.parentId);
  return (
    <div className="space-y-6">
      <div className="flex justify-end"><PdfButton doc="avance" label="Descargar resumen (PDF)" title="Avance estratégico" /></div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Objetivos activos" value={active.length} href="/estrategia/objetivos" />
        <StatCard label="Avance promedio" value={avg === null ? "—" : `${avg.toFixed(0)}%`} tone="brand" />
        <StatCard label="Objetivos en riesgo o vencidos" value={atRisk} tone={atRisk ? "warning" : "neutral"} />
        <StatCard label="Riesgos altos abiertos" value={highRisks} tone={highRisks ? "negative" : "neutral"} hint={`Planes activos: ${plans.find((p) => p.status === "ACTIVE")?._count ?? 0}`} href="/estrategia/riesgos" />
      </div>
      <Section title="Objetivos estratégicos y su avance" flush>
        {strategic.length === 0 ? <EmptyState title="Aún no se definen objetivos estratégicos" description="Defina objetivos SMART con indicador, valor inicial, meta, fecha límite y responsable." /> : (
          <ul className="divide-y divide-border">
            {strategic.map((o) => {
              const pct = objectiveProgress(o.baselineValue, o.targetValue, o.currentValue);
              return (
                <li key={o.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/estrategia/objetivos/${o.id}`} className="font-medium hover:text-brand">{o.title}</Link>
                    <div className="flex items-center gap-2"><StatusBadge group="ObjectiveStatus" value={o.status} /><span className="text-xs text-muted">Vence {formatDate(o.dueDate)}</span></div>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-2 flex-1 rounded bg-canvas"><div className="h-2 rounded bg-brand" style={{ width: `${pct}%` }} /></div>
                    <span className="w-12 text-right text-sm font-semibold tabular-nums">{pct.toFixed(0)}%</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">{o.indicator}: {o.currentValue.toString()} {o.unit ?? ""} (meta {o.targetValue.toString()}) · {o.ownerUserId ? umap.get(o.ownerUserId) : "Sin responsable"} · {o.children.length} objetivo(s) derivados</p>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
