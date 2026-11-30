import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { Badge } from "@/components/ui";
import { saveSwotAction, saveSwotItemAction, deleteAnalysisItemAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { analysisFields } from "../../fields";
import type { FieldDef } from "@/components/shared/entity-form";

const Q = [
  ["STRENGTH", "Fortalezas", "border-t-positive"], ["WEAKNESS", "Debilidades", "border-t-negative"],
  ["OPPORTUNITY", "Oportunidades", "border-t-info"], ["THREAT", "Amenazas", "border-t-warning"],
] as const;

export default async function SwotDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("strategy:view");
  const { id } = await params;
  const a = await db.swotAnalysis.findFirst({ where: { id, organizationId: ctx.orgId }, include: { items: { orderBy: [{ impact: "desc" }, { createdAt: "asc" }] } } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap] = await Promise.all([branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId)]);
  const canEdit = can(ctx, "strategy:edit", a.branchId);
  const itemFields = (quadrant?: string): FieldDef[] => [
    { name: "quadrant", label: "Cuadrante", type: "select", required: true, options: Q.map(([v, l]) => ({ value: v, label: l })), disabled: !!quadrant && false },
    { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true },
    { name: "description", label: "Descripción", type: "textarea", rows: 2, required: true },
    { name: "ownerUserId", label: "Responsable", type: "select", options: uopts, emptyLabel: "—" },
    { name: "evidence", label: "Evidencia", type: "textarea", rows: 2 }, { name: "actions", label: "Acciones definidas", type: "textarea", rows: 2 },
  ];
  const fields = analysisFields(bopts);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/estrategia/foda", label: "FODA" }} title={a.title} description={`${branchLabel(bmap, a.branchId)} · ${formatDate(a.analysisDate)}${a.description ? ` · ${a.description}` : ""}`}
        actions={canEdit ? <FormDialog title="Editar análisis" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveSwotAction} hidden={{ id: a.id }} fields={fields} defaultValues={formValues(a, fields, { branchId: a.branchId ?? "CORPORATE" })} /> : null} />
      <div className="grid gap-4 md:grid-cols-2">
        {Q.map(([q, title, color]) => (
          <Section key={q} title={title} className={`border-t-4 ${color}`} flush actions={canEdit ? <FormDialog title={`Agregar a ${title.toLowerCase()}`} triggerLabel="Agregar" triggerSize="sm" action={saveSwotItemAction} hidden={{ analysisId: a.id }} fields={itemFields(q)} defaultValues={{ quadrant: q, impact: "3" }} /> : null}>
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
                      <FormDialog title="Editar elemento" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveSwotItemAction} hidden={{ id: i.id, analysisId: a.id }} fields={itemFields()} defaultValues={formValues(i, itemFields())} />
                      <ConfirmAction action={deleteAnalysisItemAction} payload={{ id: i.id, kind: "SWOT" }} label="Quitar" variant="ghost" title="Quitar elemento" message="Se eliminará del análisis (queda registro en la auditoría)." />
                    </div>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        ))}
      </div>
    </div>
  );
}
