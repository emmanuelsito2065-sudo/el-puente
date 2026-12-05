import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { saveObjectiveAction, recordProgressAction } from "@/app/actions/strategy";
import { objectiveProgress } from "@/modules/strategy/service";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, departmentOptions } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { label } from "@/lib/labels";
import { objectiveFields } from "../../fields";
import { PdfButton } from "@/components/shared/pdf-button";
import { smartRows } from "@/lib/strategy-guide";

export default async function ObjectiveDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("strategy:view");
  const { id } = await params;
  const o = await db.strategicObjective.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { parent: true, children: true, progress: { orderBy: { recordedAt: "desc" } }, actionPlans: true, projects: true, tasks: { where: { archivedAt: null } }, risks: true },
  });
  if (!o || !canRead(ctx, "strategy:view", o.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap, dopts, all] = await Promise.all([
    branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), departmentOptions(ctx.orgId),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, NOT: { id: o.id } }, select: { id: true, title: true } }),
  ]);
  const fields = objectiveFields({ branches: bopts, users: uopts, departments: dopts, parents: all.map((x) => ({ value: x.id, label: x.title })) });
  const pct = objectiveProgress(o.baselineValue, o.targetValue, o.currentValue);
  const canEdit = can(ctx, "strategy:edit", o.branchId);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/estrategia/objetivos", label: "Objetivos" }} title={o.title} description={`${branchLabel(bmap, o.branchId)} · Responsable: ${o.ownerUserId ? umap.get(o.ownerUserId) : "—"}`}
        actions={<>
          <StatusBadge group="ObjectiveStatus" value={o.status} />
          <PdfButton doc="objetivo" id={o.id} title="Objetivo SMART" />
          {canEdit && <FormDialog title="Registrar avance" triggerLabel="Registrar avance" action={recordProgressAction} hidden={{ objectiveId: o.id }} columns={1} fields={[{ name: "value", label: `Valor actual del indicador (${o.unit ?? ""})`, required: true }, { name: "note", label: "Comentario", type: "textarea" }]} />}
          {canEdit && <FormDialog wide title="Editar objetivo" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveObjectiveAction} hidden={{ id: o.id }} fields={fields} defaultValues={formValues(o, fields, { branchId: o.branchId ?? "CORPORATE", baselineValue: o.baselineValue.toString(), targetValue: o.targetValue.toString() })} />}
        </>} />
      <Section title="Avance">
        <div className="flex items-center gap-4"><div className="h-3 flex-1 rounded bg-canvas"><div className="h-3 rounded bg-brand" style={{ width: `${pct}%` }} /></div><span className="text-2xl font-semibold">{pct.toFixed(0)}%</span></div>
        <p className="mt-2 text-sm text-muted">{o.indicator}: inicial {o.baselineValue.toString()} → actual {o.currentValue.toString()} → meta {o.targetValue.toString()} {o.unit ?? ""} · fecha límite {formatDate(o.dueDate)}</p>
      </Section>
      <Section title="Formato SMART" description="Cómo cumple el objetivo cada uno de los cinco criterios." flush>
        <div className="divide-y divide-border">
          {smartRows({ title: o.title, indicator: o.indicator, unit: o.unit, baselineValue: o.baselineValue.toString(), targetValue: o.targetValue.toString(), currentValue: o.currentValue.toString(), description: o.description, startDate: o.startDate ? formatDate(o.startDate) : null, dueDate: formatDate(o.dueDate), ownerName: o.ownerUserId ? umap.get(o.ownerUserId) ?? null : null }).map((r, i) => (
            <div key={r.letter} className="flex items-stretch">
              <div className={`flex w-14 shrink-0 items-center justify-center text-2xl font-bold ${i % 2 ? "bg-brand-50 text-brand" : "bg-brand text-white"}`}>{r.letter}</div>
              <div className="w-40 shrink-0 border-r border-border px-4 py-3"><p className="text-sm font-semibold">{r.name}</p><p className="text-xs text-muted">{r.question}</p></div>
              <p className="flex-1 whitespace-pre-line px-4 py-3 text-sm">{r.answer}</p>
            </div>
          ))}
        </div>
      </Section>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Detalle"><DetailList items={[
            { label: "Contribuye a", value: o.parent ? <Link className="text-brand hover:underline" href={`/estrategia/objetivos/${o.parent.id}`}>{o.parent.title}</Link> : "Objetivo estratégico" },
            { label: "Objetivos derivados", value: o.children.map((c) => c.title).join(", ") || "Ninguno" },
            { label: "Planes de acción", value: o.actionPlans.map((p) => p.title).join(", ") || "Ninguno" },
            { label: "Proyectos", value: o.projects.map((p) => p.name).join(", ") || "Ninguno" },
            { label: "Tareas vinculadas", value: `${o.tasks.filter((t) => t.status === "DONE").length} terminadas de ${o.tasks.length}` },
            { label: "Riesgos", value: o.risks.map((r) => `${r.title} (${label("RiskStatus", r.status)})`).join(", ") || "Ninguno" },
            { label: "Descripción", value: <span className="prose-content">{o.description}</span>, full: true },
          ]} /></Section>
          <Section title="Registro de avance" flush>
            <DataTable rows={o.progress} empty={<p className="px-5 py-4 text-sm text-muted">Sin registros.</p>} columns={[
              { key: "d", header: "Fecha", cell: (p) => formatDateTime(p.recordedAt) }, { key: "v", header: "Valor", align: "right", cell: (p) => p.value.toString() },
              { key: "u", header: "Registró", cell: (p) => (p.userId ? umap.get(p.userId) : "—") }, { key: "n", header: "Comentario", cell: (p) => p.note ?? "" },
            ]} />
          </Section>
        </div>
        <Section title="Historial"><HistoryPanel entityType="StrategicObjective" entityId={o.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
