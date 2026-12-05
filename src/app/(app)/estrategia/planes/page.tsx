import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveActionPlanAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { planFields } from "../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { StatusLegend } from "@/components/shared/status-legend";
import { toPoints } from "@/lib/strategy-guide";

export const metadata = { title: "Planes de acción" };

export default async function PlansPage() {
  const ctx = await requirePage("strategy:view");
  const scope = branchScope(ctx, "strategy:view", { corporateVisible: true });
  const [rows, objectives, bopts, bmap, uopts, umap] = await Promise.all([
    db.actionPlan.findMany({ where: { organizationId: ctx.orgId, ...scope }, orderBy: { createdAt: "desc" }, include: { objective: true, projects: { select: { id: true } } } }),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...scope }, select: { id: true, title: true } }),
    branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId),
  ]);
  const fields = planFields({ branches: bopts, users: uopts, objectives: objectives.map((o) => ({ value: o.id, label: o.title })) });
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Qué se hará, quién, cuándo, con cuánto y cómo.</p>
        <div className="flex flex-wrap gap-2">
        <PdfButton doc="planes" title="Planes de acción" />
        {can(ctx, "strategy:create") && <FormDialog wide title="Nuevo plan de acción" triggerLabel="Nuevo plan" action={saveActionPlanAction} fields={fields} defaultValues={{ status: "PLANNED", branchId: defaultBranchValue(ctx, "strategy:create") }} />}
        </div>
      </div>
      <StatusLegend group="WorkStatus" />
      <DataTable rows={rows} empty={<EmptyState title="Sin planes de acción" />} columns={[
        { key: "t", header: "Qué · Cómo", cell: (p) => <div><p className="font-medium">{p.title}</p>{p.initiatives && <ol className="mt-1 list-decimal pl-4 text-xs text-muted">{toPoints(p.initiatives).map((x, i) => <li key={i}>{x}</li>)}</ol>}</div> },
        { key: "o", header: "Objetivo", cell: (p) => p.objective?.title ?? "—" },
        { key: "r", header: "Quién", cell: (p) => (p.ownerUserId ? umap.get(p.ownerUserId) : "—") },
        { key: "f", header: "Cuándo", cell: (p) => `${formatDate(p.startDate)} – ${formatDate(p.dueDate)}` },
        { key: "b", header: "Cuánto", align: "right", cell: (p) => (p.budget ? formatMXN(p.budget) : "—") },
        { key: "s", header: "Ámbito", cell: (p) => branchLabel(bmap, p.branchId) },
        { key: "st", header: "Estado", cell: (p) => <StatusBadge group="WorkStatus" value={p.status} /> },
        { key: "x", header: "", cell: (p) => (can(ctx, "strategy:edit", p.branchId) ? <FormDialog wide title="Editar plan" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveActionPlanAction} hidden={{ id: p.id }} fields={fields} defaultValues={formValues(p, fields, { branchId: p.branchId ?? "CORPORATE" })} /> : null) },
      ]} />
    </Card>
  );
}
