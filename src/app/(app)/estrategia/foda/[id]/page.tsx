import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { Badge } from "@/components/ui";
import { saveSwotAction, saveSwotItemAction, deleteAnalysisItemAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { analysisFields, swotItemFields } from "../../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { STRATEGY_HELP } from "@/lib/strategy-guide";

const Q = [
  ["STRENGTH", "bg-brand text-white"], ["WEAKNESS", "bg-brand-50 text-ink"],
  ["OPPORTUNITY", "bg-brand-50 text-ink"], ["THREAT", "bg-brand text-white"],
] as const;

export default async function SwotDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("strategy:view");
  const { id } = await params;
  const a = await db.swotAnalysis.findFirst({ where: { id, organizationId: ctx.orgId }, include: { items: { orderBy: [{ impact: "desc" }, { createdAt: "asc" }] } } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap] = await Promise.all([branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId)]);
  const canEdit = can(ctx, "strategy:edit", a.branchId);
  const itemFields = () => swotItemFields(uopts);
  const fields = analysisFields(bopts);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/estrategia/foda", label: "FODA" }} title={a.title} description={`${branchLabel(bmap, a.branchId)} · ${formatDate(a.analysisDate)}${a.description ? ` · ${a.description}` : ""}`}
        actions={<>
          <PdfButton doc="foda" id={a.id} title="Análisis FODA" />
          {canEdit ? <FormDialog title="Editar análisis" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveSwotAction} hidden={{ id: a.id }} fields={fields} defaultValues={formValues(a, fields, { branchId: a.branchId ?? "CORPORATE" })} /> : null}
        </>} />
      <div className="hidden grid-cols-2 gap-4 text-center text-xs font-semibold uppercase tracking-wide text-muted md:grid"><span>Positivo (ayuda)</span><span>Negativo (perjudica)</span></div>
      <div className="grid gap-4 md:grid-cols-2">
        {Q.map(([q, head]) => {
          const meta = STRATEGY_HELP.swot[q];
          const title = meta.name;
          return (
          <div key={q} className="overflow-hidden rounded-lg border border-border bg-white">
            <div className={`flex items-center gap-3 px-4 py-3 ${head}`}>
              <span className="text-3xl font-bold leading-none">{meta.short}</span>
              <div className="flex-1"><p className="font-semibold">{title}</p><p className="text-xs opacity-80">{meta.side}</p></div>
              {canEdit ? <FormDialog title={`Agregar a ${title.toLowerCase()}`} description={meta.help} triggerLabel="Agregar" triggerSize="sm" triggerVariant="secondary" action={saveSwotItemAction} hidden={{ analysisId: a.id }} fields={itemFields()} defaultValues={{ quadrant: q, impact: "3" }} /> : null}
            </div>
            <p className="border-b border-border bg-canvas px-4 py-2 text-xs text-muted">{meta.help}</p>
            {a.items.filter((i) => i.quadrant === q).length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin elementos.</p> : (
              <ul className="divide-y divide-border">
                {a.items.filter((i) => i.quadrant === q).map((i) => (
                  <li key={i.id} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm">{i.description}</p>
                      <Badge tone={i.impact >= 4 ? "brand" : "neutral"}>Impacto {i.impact}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">{i.ownerUserId ? `Responsable: ${umap.get(i.ownerUserId)}` : ""}{i.evidence ? ` · Evidencia: ${i.evidence}` : ""}</p>
                    {i.actions && <p className="mt-1 text-xs">Acciones: {i.actions}</p>}
                    {canEdit && <div className="mt-1 flex gap-1">
                      <FormDialog title="Editar elemento" description={meta.help} triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveSwotItemAction} hidden={{ id: i.id, analysisId: a.id }} fields={itemFields()} defaultValues={formValues(i, itemFields())} />
                      <ConfirmAction action={deleteAnalysisItemAction} payload={{ id: i.id, kind: "SWOT" }} label="Quitar" variant="ghost" title="Quitar elemento" message="Se eliminará del análisis (queda registro en la auditoría)." />
                    </div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          );
        })}
      </div>
    </div>
  );
}
