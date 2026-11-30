import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { saveProjectAction, saveTaskAction } from "@/app/actions/work";
import { taskFormData } from "@/modules/work/queries";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { projectFields } from "../fields";
import { taskFields } from "../../fields";

export default async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("tasks:view");
  const { id } = await params;
  const p = await db.project.findFirst({ where: { id, organizationId: ctx.orgId }, include: { tasks: { where: { archivedAt: null }, orderBy: { dueDate: "asc" } }, objective: true, actionPlan: true, risks: true } });
  if (!p || !canRead(ctx, "tasks:view", p.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap, fd, objectives, plans] = await Promise.all([
    branchOptions(ctx, "tasks:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), taskFormData(ctx),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, title: true } }), db.actionPlan.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, title: true } }),
  ]);
  const fields = projectFields({ branches: bopts, users: uopts, objectives: objectives.map((o) => ({ value: o.id, label: o.title })), plans: plans.map((x) => ({ value: x.id, label: x.title })) });
  const done = p.tasks.filter((t) => t.status === "DONE").length;
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/tareas/proyectos", label: "Proyectos" }} title={p.name} description={`${branchLabel(bmap, p.branchId)} · Responsable: ${p.ownerUserId ? umap.get(p.ownerUserId) : "—"}`}
        actions={<>
          <StatusBadge group="WorkStatus" value={p.status} />
          {can(ctx, "tasks:edit", p.branchId) && <FormDialog wide title="Editar proyecto" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveProjectAction} hidden={{ id: p.id }} fields={fields} defaultValues={formValues(p, fields, { branchId: p.branchId ?? "CORPORATE" })} />}
          {can(ctx, "tasks:create") && <FormDialog wide title="Nueva tarea del proyecto" triggerLabel="Nueva tarea" action={saveTaskAction} fields={taskFields(fd)} defaultValues={{ projectId: p.id, branchId: p.branchId ?? "CORPORATE", priority: "MEDIUM" }} />}
        </>} />
      <Section title="Avance">
        <div className="flex items-center gap-3"><div className="h-3 flex-1 rounded bg-canvas"><div className="h-3 rounded bg-brand" style={{ width: `${p.tasks.length ? (done / p.tasks.length) * 100 : 0}%` }} /></div><span className="text-sm font-medium">{done} de {p.tasks.length} tareas</span></div>
      </Section>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Tareas" flush>
            <DataTable rows={p.tasks} rowHref={(t) => `/tareas/${t.id}`} empty={<p className="px-5 py-4 text-sm text-muted">Sin tareas.</p>} columns={[
              { key: "t", header: "Tarea", cell: (t) => t.title }, { key: "r", header: "Responsable", cell: (t) => (t.assigneeUserId ? umap.get(t.assigneeUserId) : "—") },
              { key: "d", header: "Fecha límite", cell: (t) => formatDateTime(t.dueDate) }, { key: "s", header: "Estado", cell: (t) => <StatusBadge group="TaskStatus" value={t.status} /> },
            ]} />
          </Section>
          <Section title="Detalle"><DetailList items={[
            { label: "Periodo", value: `${formatDate(p.startDate)} – ${formatDate(p.dueDate)}` }, { label: "Presupuesto", value: p.budget ? formatMXN(p.budget) : null },
            { label: "Objetivo", value: p.objective?.title }, { label: "Plan de acción", value: p.actionPlan?.title },
            { label: "Riesgos", value: p.risks.map((r) => r.title).join(", ") || null }, { label: "Descripción", value: <span className="prose-content">{p.description}</span>, full: true },
          ]} /></Section>
          <LinkedDocuments ctx={ctx} entityType="Project" entityId={p.id} />
        </div>
        <Section title="Historial"><HistoryPanel entityType="Project" entityId={p.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
