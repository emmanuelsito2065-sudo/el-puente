import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge } from "@/components/shared/page";
import { FormDialog, ConfirmAction, ActionButton } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { Badge } from "@/components/ui";
import { saveMeetingAction, setMeetingStatusAction, saveMinuteAction, addAgreementAction, agreementToTaskAction } from "@/app/actions/work";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import { label } from "@/lib/labels";
import { meetingFields } from "../fields";

export default async function MeetingDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("meetings:view");
  const { id } = await params;
  const m = await db.meeting.findFirst({ where: { id, organizationId: ctx.orgId }, include: { participants: true, minute: { include: { agreements: { include: { task: { select: { id: true, status: true } } } } } } } });
  if (!m || !canRead(ctx, "meetings:view", m.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap, tz] = await Promise.all([branchOptions(ctx, "meetings:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", m.branchId)]);
  const fields = meetingFields({ branches: bopts, users: uopts });
  const canEdit = can(ctx, "meetings:edit", m.branchId);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/reuniones", label: "Reuniones" }} title={m.title} description={`${formatDateTime(m.startsAt, tz)} – ${formatDateTime(m.endsAt, tz).slice(-5)} · ${m.location ?? "Sin lugar"} · ${branchLabel(bmap, m.branchId)}`}
        actions={<>
          <StatusBadge group="MeetingStatus" value={m.status} />
          {canEdit && m.status !== "CANCELLED" && <FormDialog wide title={m.minute ? "Editar minuta" : "Registrar minuta"} triggerLabel={m.minute ? "Editar minuta" : "Registrar minuta"} action={saveMinuteAction} hidden={{ meetingId: m.id }}
            defaultValues={{ topics: m.minute?.topics ?? m.agenda ?? "", decisions: m.minute?.decisions ?? "", notes: m.minute?.notes ?? "", attendedIds: m.participants.filter((p) => p.attended || !m.minute).map((p) => p.id) }}
            fields={[{ name: "topics", label: "Temas tratados", type: "textarea", rows: 6, required: true }, { name: "decisions", label: "Decisiones", type: "textarea", rows: 4 }, { name: "notes", label: "Notas", type: "textarea" }, { name: "attendedIds", label: "Asistieron", type: "multicheck", options: m.participants.map((p) => ({ value: p.id, label: p.name })) }]} />}
          {canEdit && m.status === "SCHEDULED" && <FormDialog wide title="Editar reunión" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveMeetingAction} hidden={{ id: m.id }} fields={fields}
            defaultValues={formValues(m, fields, { branchId: m.branchId ?? "CORPORATE", participantIds: m.participants.filter((p) => p.userId).map((p) => p.userId!), externalParticipants: m.participants.filter((p) => !p.userId).map((p) => p.name).join(", ") }, tz)} />}
          {canEdit && m.status === "SCHEDULED" && <ConfirmAction action={setMeetingStatusAction} payload={{ id: m.id, status: "CANCELLED" }} label="Cancelar" variant="ghost" title="Cancelar reunión" message="La reunión quedará cancelada." reason />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Convocatoria"><DetailList items={[
            { label: "Responsable", value: m.organizerUserId ? umap.get(m.organizerUserId) : null },
            { label: "Participantes", value: m.participants.map((p) => `${p.name}${m.minute ? (p.attended ? " ✓" : " (no asistió)") : ""}`).join(", ") },
            { label: "Objetivo", value: <span className="prose-content">{m.objective}</span>, full: true }, { label: "Agenda", value: <span className="prose-content">{m.agenda}</span>, full: true },
          ]} /></Section>
          {m.minute ? (
            <>
              <Section title="Minuta"><DetailList columns={1} items={[{ label: "Temas tratados", value: <span className="prose-content">{m.minute.topics}</span> }, { label: "Decisiones", value: <span className="prose-content">{m.minute.decisions}</span> }, { label: "Notas", value: <span className="prose-content">{m.minute.notes}</span> }]} /></Section>
              <Section title="Acuerdos" flush actions={canEdit ? <FormDialog title="Nuevo acuerdo" triggerLabel="Agregar acuerdo" triggerSize="sm" action={addAgreementAction} hidden={{ meetingId: m.id }} defaultValues={{ createTask: true }}
                fields={[{ name: "description", label: "Acuerdo", type: "textarea", rows: 2, required: true }, { name: "responsibleUserId", label: "Responsable", type: "select", options: uopts, emptyLabel: "—" }, { name: "dueDate", label: "Fecha límite", type: "date" }, { name: "createTask", label: "Tarea", type: "checkbox", placeholder: "Crear tarea con este acuerdo" }]} /> : null}>
                {m.minute.agreements.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin acuerdos.</p> : (
                  <ul className="divide-y divide-border">
                    {m.minute.agreements.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                        <div><p className="text-sm">{a.description}</p><p className="text-xs text-muted">{a.responsibleUserId ? umap.get(a.responsibleUserId) : "Sin responsable"} · {formatDate(a.dueDate)}</p></div>
                        {a.task ? <Link href={`/tareas/${a.task.id}`}><Badge tone="info">Tarea: {label("TaskStatus", a.task.status)}</Badge></Link> : can(ctx, "tasks:create") ? <ActionButton action={agreementToTaskAction} payload={{ id: a.id }} label="Convertir en tarea" successMessage="Tarea creada." /> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </>
          ) : <Section title="Minuta"><p className="text-sm text-muted">Aún no se registra la minuta.</p></Section>}
          <LinkedDocuments ctx={ctx} entityType="Meeting" entityId={m.id} title="Documentos y evidencias" />
        </div>
        <Section title="Historial"><HistoryPanel entityType="Meeting" entityId={m.id} orgId={ctx.orgId} tz={tz} /></Section>
      </div>
    </div>
  );
}
