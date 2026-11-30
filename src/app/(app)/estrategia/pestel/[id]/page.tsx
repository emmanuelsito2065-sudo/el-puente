import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DataTable } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { Badge } from "@/components/ui";
import { savePestelAction, savePestelFactorAction, deleteAnalysisItemAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { options, label } from "@/lib/labels";
import { analysisFields } from "../../fields";
import type { FieldDef } from "@/components/shared/entity-form";

export default async function PestelDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("strategy:view");
  const { id } = await params;
  const a = await db.pestelAnalysis.findFirst({ where: { id, organizationId: ctx.orgId }, include: { factors: { orderBy: { category: "asc" } } } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap] = await Promise.all([branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId)]);
  const canEdit = can(ctx, "strategy:edit", a.branchId);
  const fFields: FieldDef[] = [
    { name: "category", label: "Categoría", type: "select", options: options("PestelCategory"), required: true },
    { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true }, { name: "probability", label: "Probabilidad (1-5)", type: "number", min: 1, max: 5, required: true },
    { name: "ownerUserId", label: "Responsable", type: "select", options: uopts, emptyLabel: "—" },
    { name: "description", label: "Factor externo", type: "textarea", rows: 2, required: true }, { name: "response", label: "Medidas de respuesta", type: "textarea", rows: 2 },
  ];
  const fields = analysisFields(bopts);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/estrategia/pestel", label: "PESTEL" }} title={a.title} description={`${branchLabel(bmap, a.branchId)} · ${formatDate(a.analysisDate)}`}
        actions={canEdit ? <>
          <FormDialog title="Editar análisis" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={savePestelAction} hidden={{ id: a.id }} fields={fields} defaultValues={formValues(a, fields, { branchId: a.branchId ?? "CORPORATE" })} />
          <FormDialog title="Nuevo factor" triggerLabel="Agregar factor" action={savePestelFactorAction} hidden={{ analysisId: a.id }} fields={fFields} defaultValues={{ impact: "3", probability: "3", category: "ECONOMIC" }} />
        </> : null} />
      <Section title="Factores externos" description="Prioridad = impacto × probabilidad." flush>
        <DataTable rows={a.factors} empty={<p className="px-5 py-4 text-sm text-muted">Sin factores registrados.</p>} columns={[
          { key: "c", header: "Categoría", cell: (f) => label("PestelCategory", f.category) },
          { key: "d", header: "Factor", cell: (f) => f.description },
          { key: "p", header: "Prioridad", align: "right", cell: (f) => <Badge tone={f.impact * f.probability >= 15 ? "negative" : f.impact * f.probability >= 8 ? "warning" : "neutral"}>{f.impact * f.probability}</Badge> },
          { key: "r", header: "Respuesta", cell: (f) => <span className="text-xs">{f.response}</span> },
          { key: "o", header: "Responsable", cell: (f) => (f.ownerUserId ? umap.get(f.ownerUserId) : "—") },
          { key: "x", header: "", cell: (f) => (canEdit ? <div className="flex gap-1">
            <FormDialog title="Editar factor" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={savePestelFactorAction} hidden={{ id: f.id, analysisId: a.id }} fields={fFields} defaultValues={formValues(f, fFields)} />
            <ConfirmAction action={deleteAnalysisItemAction} payload={{ id: f.id, kind: "PESTEL" }} label="Quitar" variant="ghost" title="Quitar factor" message="Se eliminará del análisis." />
          </div> : null) },
        ]} />
      </Section>
    </div>
  );
}
