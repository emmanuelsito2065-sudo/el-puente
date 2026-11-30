import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { EntityForm } from "@/components/shared/entity-form";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { saveTaskAction, setTaskStatusAction, addCommentAction, archiveTaskAction } from "@/app/actions/work";
import { canWorkOnTask } from "@/modules/work/service";
import { taskFormData } from "@/modules/work/queries";
import { branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { options } from "@/lib/labels";
import { taskFields } from "../fields";

export default async function TaskDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("tasks:view");
  const { id } = await params;
  const t = await db.task.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { project: true, parent: true, subtasks: { where: { archivedAt: null } }, objective: true, procedure: true, collaborators: true, comments: { orderBy: { createdAt: "asc" } }, agreement: { include: { minute: { include: { meeting: true } } } } },
  });
  if (!t || !canRead(ctx, "tasks:view", t.branchId, true)) notFound();
  const involved = canWorkOnTask(ctx, t);
  if (!involved && !can(ctx, "tasks:manage_all", t.branchId)) notFound();
  const [fd, bmap, umap, tz] = await Promise.all([taskFormData(ctx), branchNameMap(ctx.orgId), userNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", t.branchId)]);
  const fields = taskFields({ ...fd, parents: (await db.task.findMany({ where: { organizationId: ctx.orgId, parentTaskId: null, archivedAt: null, NOT: { id: t.id }, status: { notIn: ["DONE", "CANCELLED"] } }, select: { id: true, title: true }, take: 200 })).map((x) => ({ value: x.id, label: x.title })) });
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/tareas", label: "Tareas" }} title={t.title} description={`${branchLabel(bmap, t.branchId)}${t.project ? ` · Proyecto: ${t.project.name}` : ""}`}
        actions={<>
          <StatusBadge group="Priority" value={t.priority} /><StatusBadge group="TaskStatus" value={t.status} />
          {involved && <FormDialog title="Actualizar estado" triggerLabel="Estado / avance" action={setTaskStatusAction} hidden={{ id: t.id }} columns={1} defaultValues={{ status: t.status, progress: String(t.progress) }}
            fields={[{ name: "status", label: "Estado", type: "select", options: options("TaskStatus"), required: true }, { name: "progress", label: "Avance (%)", type: "number", min: 0, max: 100 }]} />}
          {involved && <FormDialog wide title="Editar tarea" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveTaskAction} hidden={{ id: t.id }} fields={fields} defaultValues={formValues(t, fields, { branchId: t.branchId ?? "CORPORATE", collaboratorIds: t.collaborators.map((c) => c.userId) }, tz)} />}
          {can(ctx, "tasks:create") && <FormDialog wide title="Nueva subtarea" triggerLabel="Subtarea" triggerVariant="secondary" action={saveTaskAction} fields={fields} defaultValues={{ parentTaskId: t.parentTaskId ? "" : t.id, branchId: t.branchId ?? "CORPORATE", projectId: t.projectId ?? "", priority: "MEDIUM" }} />}
          {can(ctx, "tasks:archive", t.branchId) && <ConfirmAction action={archiveTaskAction} payload={{ id: t.id }} label="Archivar" variant="ghost" title="Archivar tarea" message="La tarea dejará de mostrarse; su historial se conserva." redirectTo="/tareas" />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Detalle">
            <div className="mb-4 flex items-center gap-3"><div className="h-2 flex-1 rounded bg-canvas"><div className="h-2 rounded bg-brand" style={{ width: `${t.progress}%` }} /></div><span className="text-sm font-medium">{t.progress}%</span></div>
            <DetailList items={[
              { label: "Responsable", value: t.assigneeUserId ? umap.get(t.assigneeUserId) : "Sin asignar" },
              { label: "Colaboradores", value: t.collaborators.map((c) => umap.get(c.userId)).join(", ") || "—" },
              { label: "Inicio", value: formatDate(t.startDate) }, { label: "Fecha límite", value: formatDateTime(t.dueDate, tz) },
              { label: "Creada por", value: t.createdById ? umap.get(t.createdById) : null }, { label: "Terminada", value: formatDateTime(t.completedAt, tz) },
              { label: "Tarea superior", value: t.parent ? <Link className="text-brand hover:underline" href={`/tareas/${t.parent.id}`}>{t.parent.title}</Link> : null },
              { label: "Objetivo", value: t.objective ? <Link className="text-brand hover:underline" href={`/estrategia/objetivos/${t.objective.id}`}>{t.objective.title}</Link> : null },
              { label: "Procedimiento", value: t.procedure ? <Link className="text-brand hover:underline" href={`/procedimientos/${t.procedure.id}`}>{t.procedure.code} · {t.procedure.title}</Link> : null },
              { label: "Origen", value: t.agreement ? <Link className="text-brand hover:underline" href={`/reuniones/${t.agreement.minute.meeting.id}`}>Acuerdo de «{t.agreement.minute.meeting.title}»</Link> : null },
              { label: "Descripción", value: <span className="prose-content">{t.description}</span>, full: true },
            ]} />
          </Section>
          {t.subtasks.length > 0 && <Section title="Subtareas" flush>
            <DataTable rows={t.subtasks} rowHref={(s) => `/tareas/${s.id}`} empty={null} columns={[
              { key: "t", header: "Subtarea", cell: (s) => s.title }, { key: "r", header: "Responsable", cell: (s) => (s.assigneeUserId ? umap.get(s.assigneeUserId) : "—") },
              { key: "d", header: "Fecha límite", cell: (s) => formatDateTime(s.dueDate, tz) }, { key: "s", header: "Estado", cell: (s) => <StatusBadge group="TaskStatus" value={s.status} /> },
            ]} />
          </Section>}
          <Section title="Comentarios">
            {t.comments.length === 0 ? <p className="mb-4 text-sm text-muted">Sin comentarios.</p> : (
              <ul className="mb-4 space-y-3">{t.comments.map((c) => <li key={c.id} className="rounded-md bg-canvas p-3"><p className="text-xs text-muted">{umap.get(c.userId)} · {formatDateTime(c.createdAt, tz)}</p><p className="prose-content mt-1">{c.body}</p></li>)}</ul>
            )}
            <EntityForm columns={1} action={addCommentAction} hidden={{ taskId: t.id }} fields={[{ name: "body", label: "Agregar comentario", type: "textarea", rows: 3, required: true }]} submitLabel="Comentar" successMessage="Comentario agregado." />
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Task" entityId={t.id} title="Archivos adjuntos" />
        </div>
        <Section title="Historial"><HistoryPanel entityType="Task" entityId={t.id} orgId={ctx.orgId} tz={tz} /></Section>
      </div>
    </div>
  );
}
