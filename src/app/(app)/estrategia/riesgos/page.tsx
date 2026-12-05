import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveRiskAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { formValues } from "@/lib/form-values";
import { riskFields } from "../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { StatusLegend } from "@/components/shared/status-legend";
import { RiskHeatmap } from "@/components/strategy/risk-heatmap";
import { Section } from "@/components/shared/page";
import { toPoints } from "@/lib/strategy-guide";

export const metadata = { title: "Riesgos" };

export default async function RisksPage() {
  const ctx = await requirePage("strategy:view");
  const scope = branchScope(ctx, "strategy:view", { corporateVisible: true });
  const [rows, objectives, bopts, bmap, uopts, umap] = await Promise.all([
    db.risk.findMany({ where: { organizationId: ctx.orgId, ...scope }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { objective: true } }),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...scope }, select: { id: true, title: true } }),
    branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId),
  ]);
  const fields = riskFields({ branches: bopts, users: uopts, objectives: objectives.map((o) => ({ value: o.id, label: o.title })) });
  const level = (n: number) => (n >= 15 ? <Badge tone="negative">Alto ({n})</Badge> : n >= 8 ? <Badge tone="warning">Medio ({n})</Badge> : <Badge tone="positive">Bajo ({n})</Badge>);
  return (
    <div className="space-y-6">
    <Section title="Matriz de riesgos" description="Probabilidad × impacto de los riesgos abiertos.">
      <RiskHeatmap risks={rows.map((r) => ({ probability: r.probability, impact: r.impact, closed: r.status === "CLOSED" }))} />
    </Section>
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Nivel de riesgo = probabilidad × impacto (1-25). Alto ≥ 15, medio 8-14, bajo &lt; 8.</p>
        <div className="flex flex-wrap gap-2">
        <PdfButton doc="riesgos" title="Matriz de riesgos" />
        {can(ctx, "strategy:create") && <FormDialog wide title="Nuevo riesgo" triggerLabel="Nuevo riesgo" action={saveRiskAction} fields={fields} defaultValues={{ status: "IDENTIFIED", probability: "3", impact: "3", branchId: defaultBranchValue(ctx, "strategy:create") }} />}
        </div>
      </div>
      <StatusLegend group="RiskStatus" />
      <DataTable rows={rows} empty={<EmptyState title="Sin riesgos registrados" />} columns={[
        { key: "t", header: "Riesgo", cell: (r) => <div><p className="font-medium">{r.title}</p>{r.mitigation && <ul className="mt-1 list-disc pl-4 text-xs text-muted">{toPoints(r.mitigation).map((m, i) => <li key={i}>{m}</li>)}</ul>}</div> },
        { key: "l", header: "Nivel", cell: (r) => level(r.probability * r.impact) },
        { key: "o", header: "Objetivo", cell: (r) => r.objective?.title ?? "—" },
        { key: "u", header: "Responsable", cell: (r) => (r.ownerUserId ? umap.get(r.ownerUserId) : "—") },
        { key: "b", header: "Ámbito", cell: (r) => branchLabel(bmap, r.branchId) },
        { key: "s", header: "Estado", cell: (r) => <StatusBadge group="RiskStatus" value={r.status} /> },
        { key: "x", header: "", cell: (r) => (can(ctx, "strategy:edit", r.branchId) ? <FormDialog wide title="Editar riesgo" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveRiskAction} hidden={{ id: r.id }} fields={fields} defaultValues={formValues(r, fields, { branchId: r.branchId ?? "CORPORATE" })} /> : null) },
      ]} />
    </Card>
    </div>
  );
}
