import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { completeRunAction } from "@/app/actions/operations";
import { branchNameMap, userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { label, tone } from "@/lib/labels";
import { Badge } from "@/components/ui";
import type { FieldDef } from "@/components/shared/entity-form";

export default async function RunDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("quality:view");
  const { id } = await params;
  const r = await db.checklistRun.findFirst({ where: { id, template: { organizationId: ctx.orgId } }, include: { template: { include: { items: { orderBy: { sortOrder: "asc" } } } }, items: true, incidents: true } });
  if (!r || !can(ctx, "quality:view", r.branchId)) notFound();
  const [bmap, umap] = await Promise.all([branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const resultOpts = [{ value: "PASS", label: "Cumple" }, { value: "FAIL", label: "No cumple" }, { value: "NA", label: "No aplica" }];
  const fields: FieldDef[] = [
    ...r.template.items.flatMap((i): FieldDef[] => [
      { name: `results.${i.id}`, label: `${i.text}${i.required ? "" : " (opcional)"}`, type: "select", options: resultOpts, required: i.required, emptyLabel: "— Evaluar —" },
      { name: `comments.${i.id}`, label: "Observación" },
    ]),
    { name: "notes", label: "Notas generales", type: "textarea" },
    { name: "createIncidents", label: "Incidencias", type: "checkbox", placeholder: "Generar una incidencia con los puntos que no cumplen" },
  ];
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/calidad/revisiones", label: "Revisiones" }} title={r.template.name} description={`${bmap.get(r.branchId)} · ${formatDate(r.scheduledFor)} · Responsable: ${r.assignedUserId ? umap.get(r.assignedUserId) : "—"}`}
        actions={<>
          <StatusBadge group="ChecklistRunStatus" value={r.status} />
          {r.status === "PENDING" && can(ctx, "quality:edit", r.branchId) && <FormDialog wide title="Registrar resultados" triggerLabel="Registrar resultados" action={completeRunAction} hidden={{ id: r.id }} fields={fields} defaultValues={{ createIncidents: true }} submitLabel="Completar revisión" />}
        </>} />
      <Section title={r.score ? `Resultado: ${r.score.toFixed(0)}% de cumplimiento` : "Puntos de verificación"} description={r.completedAt ? `Completada ${formatDateTime(r.completedAt)} por ${r.completedById ? umap.get(r.completedById) : ""}` : undefined} flush>
        <ul className="divide-y divide-border">
          {r.template.items.map((i) => {
            const res = r.items.find((x) => x.itemId === i.id);
            return (
              <li key={i.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                <div><p className="text-sm">{i.text}</p>{res?.comment && <p className="text-xs text-muted">{res.comment}</p>}</div>
                {res ? <Badge tone={tone("CheckResult", res.result)}>{label("CheckResult", res.result)}</Badge> : <span className="text-xs text-muted">Pendiente</span>}
              </li>
            );
          })}
        </ul>
      </Section>
      {r.notes && <Section title="Notas"><p className="prose-content">{r.notes}</p></Section>}
      {r.incidents.length > 0 && <Section title="Incidencias generadas"><ul className="space-y-1 text-sm">{r.incidents.map((i) => <li key={i.id}><Link className="text-brand hover:underline" href={`/calidad/incidencias/${i.id}`}>{i.title}</Link> · {label("IncidentStatus", i.status)}</li>)}</ul></Section>}
      <LinkedDocuments ctx={ctx} entityType="ChecklistRun" entityId={r.id} title="Fotografías" />
    </div>
  );
}
