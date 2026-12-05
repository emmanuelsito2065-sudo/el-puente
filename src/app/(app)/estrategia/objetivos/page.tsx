import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveObjectiveAction } from "@/app/actions/strategy";
import { objectiveProgress } from "@/modules/strategy/service";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, departmentOptions, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { options } from "@/lib/labels";
import { objectiveFields } from "../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { StatusLegend } from "@/components/shared/status-legend";

export const metadata = { title: "Objetivos SMART" };

export default async function ObjectivesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("strategy:view");
  const sp = await searchParams;
  const where = { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "strategy:view", { corporateVisible: true }), ...(sp.estado ? { status: sp.estado as "ON_TRACK" } : {}) };
  const [rows, bopts, bmap, uopts, umap, dopts] = await Promise.all([
    db.strategicObjective.findMany({ where, orderBy: { dueDate: "asc" }, include: { parent: true } }),
    branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), departmentOptions(ctx.orgId),
  ]);
  const fields = objectiveFields({ branches: bopts, users: uopts, departments: dopts, parents: rows.map((r) => ({ value: r.id, label: r.title })) });
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Específicos, medibles, alcanzables, relevantes y con fecha. El avance se calcula entre el valor inicial y la meta.</p>
        <div className="flex flex-wrap gap-2">
        <PdfButton doc="objetivos" title="Objetivos SMART" />
        {can(ctx, "strategy:create") && <FormDialog wide title="Nuevo objetivo SMART" triggerLabel="Nuevo objetivo" action={saveObjectiveAction} fields={fields} redirectTo="/estrategia/objetivos/" redirectWithId defaultValues={{ status: "NOT_STARTED", branchId: defaultBranchValue(ctx, "strategy:create"), baselineValue: "0" }} />}
        </div>
      </div>
      <StatusLegend group="ObjectiveStatus" />
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("ObjectiveStatus") }]} />
      <DataTable rows={rows} rowHref={(o) => `/estrategia/objetivos/${o.id}`} empty={<EmptyState title="Sin objetivos" />} columns={[
        { key: "t", header: "Objetivo", cell: (o) => o.title },
        { key: "i", header: "Indicador", cell: (o) => `${o.indicator}${o.unit ? ` (${o.unit})` : ""}` },
        { key: "p", header: "Avance", cell: (o) => { const pct = objectiveProgress(o.baselineValue, o.targetValue, o.currentValue); return <div className="flex min-w-28 items-center gap-2"><div className="h-2 flex-1 rounded bg-canvas"><div className="h-2 rounded bg-brand" style={{ width: `${pct}%` }} /></div><span className="w-9 text-right text-xs font-semibold tabular-nums">{pct.toFixed(0)}%</span></div>; } },
        { key: "d", header: "Fecha límite", cell: (o) => <span className={o.dueDate < new Date() && o.status !== "ACHIEVED" ? "text-negative" : ""}>{formatDate(o.dueDate)}</span> },
        { key: "r", header: "Responsable", cell: (o) => (o.ownerUserId ? umap.get(o.ownerUserId) : "—") },
        { key: "b", header: "Ámbito", cell: (o) => branchLabel(bmap, o.branchId) },
        { key: "s", header: "Estado", cell: (o) => <StatusBadge group="ObjectiveStatus" value={o.status} /> },
      ]} />
    </Card>
  );
}
