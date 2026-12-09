import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { InfoTip } from "@/components/shared/info-tip";
import { saveShiftTemplateAction, archiveShiftTemplateAction, createSuggestedShiftsAction } from "@/app/actions/schedules";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { templateBlocks } from "@/modules/schedules/grid";
import { formValues } from "@/lib/form-values";
import { label } from "@/lib/labels";
import { shiftFields } from "./fields";

export const metadata = { title: "Plantillas de turno" };

export default async function ShiftTemplatesPage() {
  const ctx = await requirePage("schedules:view");
  const [shifts, bopts, bmap, branch] = await Promise.all([
    db.shift.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "schedules:view", { corporateVisible: true }) }, orderBy: [{ branchId: "asc" }, { startTime: "asc" }] }),
    branchOptions(ctx, "schedules:create", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
    ctx.activeBranchId ? db.branch.findFirst({ where: { id: ctx.activeBranchId, organizationId: ctx.orgId } }) : null,
  ]);
  const fields = shiftFields(bopts);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="flex items-center gap-1 text-sm text-muted">
          Los turnos que se usan en la cuadrícula. Créelos una vez y luego solo dé clic para asignarlos.
          <InfoTip text="Ejemplo para una tienda que abre 6:30 y cierra 19:00: Mañana 6:30–14:30, Tarde 11:00–19:00, Partido 6:30–10:30 y 15:00–19:00, Apoyo 10:00–16:00." />
        </p>
        <div className="flex flex-wrap gap-2">
          {branch && can(ctx, "schedules:create", branch.id) && (
            <ConfirmAction action={createSuggestedShiftsAction} payload={{ branchId: branch.id }} label="Crear plantillas sugeridas" title="Plantillas sugeridas"
              message={`Se crean Mañana, Tarde, Partido y Apoyo según el horario de ${bmap.get(branch.id)} (abre ${branch.openTime ?? "06:30"}, cierra ${branch.closeTime ?? "19:00"}). Las que ya existan con ese nombre no se repiten. Después puede editarlas.`} />
          )}
          {can(ctx, "schedules:create") && (
            <FormDialog title="Nueva plantilla de turno" triggerLabel="Nueva plantilla" action={saveShiftTemplateAction} fields={fields}
              defaultValues={{ branchId: defaultBranchValue(ctx, "schedules:create"), kind: "NORMAL", breakMinutes: "30", color: "#2563EB" }} />
          )}
        </div>
      </div>
      <DataTable rows={shifts} empty={<EmptyState title="Todavía no hay plantillas de turno" description={branch ? "Use «Crear plantillas sugeridas» para empezar rápido, o cree una nueva." : "Elija una sucursal arriba para crear plantillas sugeridas, o cree una nueva."} />} columns={[
        { key: "n", header: "Turno", cell: (s) => <span className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ backgroundColor: s.color }} /><b className="font-medium">{s.name}</b></span> },
        { key: "k", header: "Tipo", cell: (s) => <Badge tone={s.kind === "SPLIT" ? "neutral" : s.kind === "SUPPORT" ? "warning" : "info"}>{label("ShiftKind", s.kind)}</Badge> },
        { key: "h", header: "Horario", cell: (s) => <span className="tabular-nums">{templateBlocks(s).map((b) => `${b.start}–${b.end}`).join(" y ")}</span> },
        { key: "d", header: "Comida", cell: (s) => (s.breakMinutes ? `${s.breakMinutes} min` : "—") },
        { key: "b", header: "Sucursal", cell: (s) => branchLabel(bmap, s.branchId) },
        {
          key: "a", header: "", cell: (s) => (can(ctx, "schedules:edit", s.branchId) ? (
            <div className="flex justify-end gap-1">
              <FormDialog title="Editar plantilla" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveShiftTemplateAction} hidden={{ id: s.id }} fields={fields} defaultValues={formValues(s, fields, { branchId: s.branchId ?? "CORPORATE" })} />
              <ConfirmAction action={archiveShiftTemplateAction} payload={{ id: s.id }} label="Quitar" variant="ghost" title="Quitar plantilla" message="Ya no aparecerá para asignar. Los turnos que ya se pusieron con ella se conservan." />
            </div>
          ) : null),
        },
      ]} />
    </Card>
  );
}
