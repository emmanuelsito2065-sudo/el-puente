import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveShiftAction } from "@/app/actions/schedules";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formValues } from "@/lib/form-values";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Turnos" };

export default async function ShiftsPage() {
  const ctx = await requirePage("schedules:view");
  const [shifts, bopts, bmap] = await Promise.all([
    db.shift.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "schedules:view", { corporateVisible: true }) }, orderBy: { startTime: "asc" }, include: { _count: { select: { assignments: true } } } }),
    branchOptions(ctx, "schedules:create", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
  ]);
  const fields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true, placeholder: "P. ej. Matutino" },
    { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true, help: "Corporativo: disponible para todas las sucursales." },
    { name: "startTime", label: "Inicio", type: "time", required: true },
    { name: "endTime", label: "Fin", type: "time", required: true, help: "Si es menor que el inicio, el turno termina al día siguiente." },
    { name: "breakMinutes", label: "Descanso (min)", type: "number", min: 0, required: true },
    { name: "color", label: "Color", type: "color" },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Plantillas de turno. No todas las sucursales tienen los mismos horarios: cree turnos corporativos o propios de cada sucursal.</p>
        {can(ctx, "schedules:create") && <FormDialog title="Nuevo turno" triggerLabel="Nuevo turno" action={saveShiftAction} fields={fields} defaultValues={{ branchId: defaultBranchValue(ctx, "schedules:create"), breakMinutes: "30", color: "#2563EB" }} />}
      </div>
      <DataTable rows={shifts} empty={<EmptyState title="Sin turnos definidos" description="Defina los turnos de trabajo para asignarlos al personal." />} columns={[
        { key: "n", header: "Turno", cell: (s) => <span className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ backgroundColor: s.color }} />{s.name}</span> },
        { key: "h", header: "Horario", cell: (s) => `${s.startTime} – ${s.endTime}` },
        { key: "d", header: "Descanso", cell: (s) => `${s.breakMinutes} min` },
        { key: "b", header: "Ámbito", cell: (s) => branchLabel(bmap, s.branchId) },
        { key: "u", header: "Asignaciones", align: "right", cell: (s) => s._count.assignments },
        { key: "a", header: "", cell: (s) => (can(ctx, "schedules:edit", s.branchId) ? <FormDialog title="Editar turno" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveShiftAction} hidden={{ id: s.id }} fields={fields} defaultValues={formValues(s, fields, { branchId: s.branchId ?? "CORPORATE" })} /> : null) },
      ]} />
    </Card>
  );
}
