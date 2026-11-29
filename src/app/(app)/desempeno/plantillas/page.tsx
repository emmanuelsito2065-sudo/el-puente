import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Badge } from "@/components/ui";
import { Section } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { saveTemplateAction, saveCriterionAction, deleteCriterionAction } from "@/app/actions/performance";
import { positionOptions } from "@/server/services/lookups";

export const metadata = { title: "Plantillas de evaluación" };

export default async function TemplatesPage() {
  const ctx = await requirePage("performance:view");
  const [templates, popts] = await Promise.all([
    db.evaluationTemplate.findMany({ where: { organizationId: ctx.orgId }, orderBy: { createdAt: "asc" }, include: { criteria: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { results: true } } } }, _count: { select: { evaluations: true } } } }),
    positionOptions(ctx.orgId),
  ]);
  const edit = can(ctx, "performance:edit", null);
  const tFields = [
    { name: "name", label: "Nombre", required: true, full: true }, { name: "description", label: "Descripción", type: "textarea" as const },
    { name: "positionId", label: "Puesto al que aplica", type: "select" as const, options: popts, emptyLabel: "Todos los puestos" }, { name: "isActive", label: "Activa", type: "checkbox" as const, placeholder: "Plantilla activa" },
  ];
  const cFields = [{ name: "name", label: "Criterio", required: true }, { name: "weight", label: "Ponderación", required: true }, { name: "description", label: "Descripción / qué se evalúa", type: "textarea" as const }];
  return (
    <div className="space-y-6">
      {edit && <div className="flex justify-end"><FormDialog title="Nueva plantilla" triggerLabel="Nueva plantilla" action={saveTemplateAction} fields={tFields} defaultValues={{ isActive: true }} /></div>}
      {templates.map((t) => (
        <Section key={t.id} title={t.name} description={`${t.description ?? ""} · ${t._count.evaluations} evaluación(es)`}
          actions={edit ? (
            <>
              {t.isActive ? <Badge tone="positive">Activa</Badge> : <Badge>Inactiva</Badge>}
              <FormDialog title="Editar plantilla" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={saveTemplateAction} hidden={{ id: t.id }} fields={tFields} defaultValues={{ name: t.name, description: t.description ?? "", positionId: t.positionId ?? "", isActive: t.isActive }} />
              <FormDialog title="Nuevo criterio" triggerLabel="Criterio" triggerSize="sm" action={saveCriterionAction} hidden={{ templateId: t.id }} fields={cFields} defaultValues={{ weight: "1" }} columns={1} />
            </>
          ) : null} flush>
          <ul className="divide-y divide-border">
            {t.criteria.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <div><p className="text-sm">{c.name} <span className="text-xs text-muted">· peso {c.weight.toString()}</span></p>{c.description && <p className="text-xs text-muted">{c.description}</p>}</div>
                {edit && (
                  <div className="flex gap-1">
                    <FormDialog title="Editar criterio" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveCriterionAction} hidden={{ id: c.id, templateId: t.id }} fields={cFields} defaultValues={{ name: c.name, weight: c.weight.toString(), description: c.description ?? "" }} columns={1} />
                    {c._count.results === 0 && <ConfirmAction action={deleteCriterionAction} payload={{ id: c.id }} label="Quitar" variant="ghost" title="Quitar criterio" message="El criterio se eliminará de la plantilla." />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}
