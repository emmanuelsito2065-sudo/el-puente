import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { CalendarView } from "./calendar-view";
import { saveCalendarEventAction, archiveCalendarEventAction, saveCalendarCategoryAction, createReminderAction } from "@/app/actions/work";
import { branchOptions, defaultBranchValue, branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime, toDateTimeInput } from "@/lib/dates";
import { options, label } from "@/lib/labels";
import { formValues } from "@/lib/form-values";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Calendario" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ evento?: string }> }) {
  const ctx = await requirePage("calendar:view");
  const sp = await searchParams;
  const [tz, cats, bopts, bmap, umap, myReminders] = await Promise.all([
    getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId), db.calendarCategory.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    branchOptions(ctx, "calendar:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userNameMap(ctx.orgId),
    db.reminder.findMany({ where: { userId: ctx.user.id, status: "PENDING" }, orderBy: { remindAt: "asc" }, take: 10 }),
  ]);
  const selected = sp.evento ? await db.calendarEvent.findFirst({ where: { id: sp.evento, organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "calendar:view", { corporateVisible: true }) }, include: { category: true } }) : null;
  const fields: FieldDef[] = [
    { name: "title", label: "Título", required: true, full: true }, { name: "startsAt", label: "Inicio", type: "datetime", required: true }, { name: "endsAt", label: "Fin", type: "datetime", required: true },
    { name: "allDay", label: "Todo el día", type: "checkbox", placeholder: "Evento de todo el día" }, { name: "categoryId", label: "Categoría", type: "select", options: cats.map((c) => ({ value: c.id, label: c.name })), emptyLabel: "—" },
    { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true }, { name: "visibility", label: "Visibilidad", type: "select", required: true, options: [{ value: "BRANCH", label: "Visible para el ámbito" }, { value: "PRIVATE", label: "Solo yo" }] },
    { name: "recurrence", label: "Repetición", type: "select", options: options("Recurrence"), required: true }, { name: "recurrenceUntil", label: "Repetir hasta", type: "date", showIf: { field: "recurrence", in: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] } },
    { name: "remindMinutes", label: "Recordatorio", type: "select", options: [{ value: "15", label: "15 minutos antes" }, { value: "60", label: "1 hora antes" }, { value: "1440", label: "1 día antes" }], emptyLabel: "Sin recordatorio" },
    { name: "description", label: "Descripción", type: "textarea" },
  ];
  const now = new Date();
  const later = new Date(now.getTime() + 3600000);
  return (
    <div className="space-y-6">
      <PageHeader title="Calendario empresarial" description="Reuniones, tareas, vencimientos, mantenimientos, entrevistas, cierres, capacitaciones y eventos en una sola vista. Cada evento enlaza a su registro original; no se duplica información."
        actions={<>
          <FormDialog title="Nuevo recordatorio personal" triggerLabel="Recordatorio" triggerVariant="secondary" columns={1} action={createReminderAction} defaultValues={{ remindAt: toDateTimeInput(later, tz) }}
            fields={[{ name: "message", label: "Mensaje", required: true }, { name: "remindAt", label: "Fecha y hora", type: "datetime", required: true }]} />
          {can(ctx, "calendar:create") && <FormDialog wide title="Nuevo evento" triggerLabel="Nuevo evento" action={saveCalendarEventAction} fields={fields} defaultValues={{ startsAt: toDateTimeInput(later, tz), endsAt: toDateTimeInput(new Date(later.getTime() + 3600000), tz), recurrence: "NONE", visibility: "BRANCH", branchId: defaultBranchValue(ctx, "calendar:create") }} />}
        </>} />
      {selected && (
        <Section title={selected.title} description={`${formatDateTime(selected.startsAt, tz)} – ${formatDateTime(selected.endsAt, tz)} · ${selected.category?.name ?? "Evento"} · ${branchLabel(bmap, selected.branchId)}`}
          actions={(selected.createdById === ctx.user.id || can(ctx, "calendar:edit", selected.branchId)) ? <>
            <FormDialog wide title="Editar evento" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={saveCalendarEventAction} hidden={{ id: selected.id }} fields={fields} defaultValues={formValues(selected, fields, { branchId: selected.branchId ?? "CORPORATE" }, tz)} />
            <ConfirmAction action={archiveCalendarEventAction} payload={{ id: selected.id }} label="Eliminar del calendario" variant="ghost" title="Archivar evento" message="El evento dejará de mostrarse (se conserva en la auditoría)." redirectTo="/calendario" />
          </> : null}>
          <DetailList items={[{ label: "Repetición", value: label("Recurrence", selected.recurrence) }, { label: "Creado por", value: selected.createdById ? umap.get(selected.createdById) : null }, { label: "Descripción", value: selected.description, full: true }]} />
        </Section>
      )}
      <CalendarView timeZone={tz} legend={cats.filter((c) => c.isSystem).map((c) => ({ name: c.name, color: c.color }))} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Mis recordatorios pendientes" description="Se envían como notificación por el proceso en segundo plano, aunque no tenga el navegador abierto.">
          {myReminders.length === 0 ? <p className="text-sm text-muted">Sin recordatorios.</p> : <ul className="space-y-1 text-sm">{myReminders.map((r) => <li key={r.id}>{formatDateTime(r.remindAt, tz)} · {r.message}</li>)}</ul>}
        </Section>
        <Section title="Categorías y colores" actions={can(ctx, "calendar:edit", null) ? <FormDialog title="Nueva categoría" triggerLabel="Nueva categoría" triggerSize="sm" columns={1} action={saveCalendarCategoryAction} defaultValues={{ color: "#2563EB" }} fields={[{ name: "name", label: "Nombre", required: true }, { name: "color", label: "Color", type: "color", required: true }]} /> : null}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {cats.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ backgroundColor: c.color }} />{c.name}</span>
                {can(ctx, "calendar:edit", null) && <FormDialog title="Editar categoría" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" columns={1} action={saveCalendarCategoryAction} hidden={{ id: c.id }} defaultValues={{ name: c.name, color: c.color }} fields={[{ name: "name", label: "Nombre", required: true }, { name: "color", label: "Color", type: "color", required: true }]} />}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
