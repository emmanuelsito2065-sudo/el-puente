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
import { label } from "@/lib/labels";
import { analysisFields, pestelFactorFields } from "../../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { STRATEGY_HELP, riskLevel } from "@/lib/strategy-guide";

export default async function PestelDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("strategy:view");
  const { id } = await params;
  const a = await db.pestelAnalysis.findFirst({ where: { id, organizationId: ctx.orgId }, include: { factors: { orderBy: { category: "asc" } } } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap] = await Promise.all([branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId)]);
  const canEdit = can(ctx, "strategy:edit", a.branchId);
  const fFields = pestelFactorFields(uopts);
  const CATS = ["POLITICAL", "ECONOMIC", "SOCIAL", "TECHNOLOGICAL", "ECOLOGICAL", "LEGAL"] as const;
  const sorted = [...a.factors].sort((x, y) => y.impact * y.probability - x.impact * x.probability);
  const fields = analysisFields(bopts);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/estrategia/pestel", label: "PESTEL" }} title={a.title} description={`${branchLabel(bmap, a.branchId)} · ${formatDate(a.analysisDate)}`}
        actions={<>
          <PdfButton doc="pestel" id={a.id} title="Análisis PESTEL" />
          {canEdit ? <>
          <FormDialog title="Editar análisis" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={savePestelAction} hidden={{ id: a.id }} fields={fields} defaultValues={formValues(a, fields, { branchId: a.branchId ?? "CORPORATE" })} />
          <FormDialog title="Nuevo factor" triggerLabel="Agregar factor" action={savePestelFactorAction} hidden={{ analysisId: a.id }} fields={fFields} defaultValues={{ impact: "3", probability: "3", category: "ECONOMIC" }} />
          </> : null}
        </>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {CATS.map((c, i) => {
          const items = a.factors.filter((f) => f.category === c);
          return (
            <div key={c} className="flex flex-col overflow-hidden rounded-lg border border-border bg-white">
              <div className={`px-3 py-2 text-center ${i % 2 ? "bg-brand-50 text-ink" : "bg-brand text-white"}`}>
                <p className="text-2xl font-bold leading-none">{STRATEGY_HELP.pestel[c].short}</p>
                <p className="text-sm font-semibold">{label("PestelCategory", c)}</p>
              </div>
              <p className="border-b border-border bg-canvas px-3 py-2 text-xs text-muted">{STRATEGY_HELP.pestel[c].help}</p>
              <ul className="flex-1 space-y-2 px-3 py-2">
                {items.length === 0 ? <li className="text-xs text-muted">Sin factores.</li> : items.map((f) => {
                  const sc = f.impact * f.probability;
                  return <li key={f.id} className="text-sm"><p>{f.description}</p><p className="text-xs text-muted">Prioridad {sc} · {riskLevel(sc).label}</p></li>;
                })}
              </ul>
              {canEdit ? <div className="border-t border-border px-3 py-2"><FormDialog title={`Nuevo factor ${label("PestelCategory", c).toLowerCase()}`} description={STRATEGY_HELP.pestel[c].help} triggerLabel="Agregar" triggerSize="sm" triggerVariant="ghost" action={savePestelFactorAction} hidden={{ analysisId: a.id }} fields={fFields} defaultValues={{ impact: "3", probability: "3", category: c }} /></div> : null}
            </div>
          );
        })}
      </div>
      <Section title="Priorización y respuesta" description="Prioridad = impacto × probabilidad. Alto: 15 a 25 · Medio: 8 a 14 · Bajo: 1 a 7." flush>
        <DataTable rows={sorted} empty={<p className="px-5 py-4 text-sm text-muted">Sin factores registrados.</p>} columns={[
          { key: "c", header: "Categoría", cell: (f) => label("PestelCategory", f.category) },
          { key: "d", header: "Factor", cell: (f) => f.description },
          { key: "p", header: "Prioridad", align: "right", cell: (f) => <Badge tone={riskLevel(f.impact * f.probability).tone}>{f.impact * f.probability} · {riskLevel(f.impact * f.probability).label}</Badge> },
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
