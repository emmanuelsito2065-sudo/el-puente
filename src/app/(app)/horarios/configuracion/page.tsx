import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DataTable, EmptyState } from "@/components/shared/page";
import { EntityForm } from "@/components/shared/entity-form";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { BranchChoice } from "@/components/schedules/branch-choice";
import { saveBranchHoursAction, saveCoverageRuleAction, deleteCoverageRuleAction } from "@/app/actions/schedules";
import { resolvePlanBranch } from "@/modules/schedules/plan";
import { branchOptions, branchNameMap } from "@/server/services/lookups";
import { DEFAULT_CLOSE, DEFAULT_MIDDAY, DEFAULT_OPEN } from "@/lib/coverage";
import { formValues } from "@/lib/form-values";
import { hoursFields, ruleFields } from "./fields";

export const metadata = { title: "Configuración de horarios" };

export default async function ScheduleSettingsPage() {
  const ctx = await requirePage("schedules:view");
  const branchId = await resolvePlanBranch(ctx);
  if (!branchId) return <BranchChoice branches={await branchOptions(ctx, "schedules:view")} />;
  const [branch, rules, positions, bmap] = await Promise.all([
    db.branch.findFirstOrThrow({ where: { id: branchId, organizationId: ctx.orgId } }),
    db.coverageRule.findMany({ where: { organizationId: ctx.orgId, branchId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.position.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, OR: [{ branchId: null }, { branchId }] }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] }),
    branchNameMap(ctx.orgId),
  ]);
  const canEdit = can(ctx, "schedules:edit", branchId);
  const posName = new Map(positions.map((p) => [p.id, p.title]));
  const fields = ruleFields(positions.map((p) => ({ value: p.id, label: p.title })));
  const name = bmap.get(branchId);
  return (
    <div className="space-y-6">
      <Section title={`Horario de la tienda — ${name}`} info="Con esto se revisa la cobertura: de la apertura al cierre, cada media hora.">
        {canEdit ? (
          <EntityForm fields={hoursFields} action={saveBranchHoursAction} hidden={{ branchId }} columns={2}
            defaultValues={{ openTime: branch.openTime ?? DEFAULT_OPEN, closeTime: branch.closeTime ?? DEFAULT_CLOSE, middayTime: branch.middayTime ?? DEFAULT_MIDDAY, minStaff: String(branch.minStaff) }} />
        ) : (
          <p className="text-sm">Abre {branch.openTime ?? DEFAULT_OPEN} · Cierra {branch.closeTime ?? DEFAULT_CLOSE} · Tarde desde {branch.middayTime ?? DEFAULT_MIDDAY} · Mínimo {branch.minStaff} persona(s)</p>
        )}
      </Section>
      <Section title="Mínimo de gente por puesto" flush
        info="Ejemplo: «Cajeras: 2 en la mañana y 2 en la tarde» y «Reparto y carga: 2 y 2». Si falta alguien se marca en amarillo; si no hay nadie, en rojo."
        actions={canEdit ? <FormDialog title="Nuevo grupo de puestos" triggerLabel="Agregar grupo" action={saveCoverageRuleAction} fields={fields} hidden={{ branchId }} defaultValues={{ minMorning: "2", minAfternoon: "2", positionIds: [] }} /> : undefined}>
        <DataTable rows={rules} empty={<EmptyState title="Sin mínimos por puesto" description="Agregue grupos como «Cajeras» o «Reparto y carga» con cuántas personas deben estar en la mañana y en la tarde." />} columns={[
          { key: "n", header: "Grupo", cell: (r) => <b className="font-medium">{r.name}</b> },
          { key: "p", header: "Puestos", cell: (r) => r.positionIds.map((id) => posName.get(id) ?? "Puesto archivado").join(", ") },
          { key: "m", header: "Mañana", align: "right", cell: (r) => r.minMorning },
          { key: "t", header: "Tarde", align: "right", cell: (r) => r.minAfternoon },
          {
            key: "a", header: "", cell: (r) => (canEdit ? (
              <div className="flex justify-end gap-1">
                <FormDialog title="Editar grupo" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveCoverageRuleAction} fields={fields} hidden={{ id: r.id, branchId }}
                  defaultValues={{ ...formValues(r, fields), positionIds: r.positionIds, minMorning: String(r.minMorning), minAfternoon: String(r.minAfternoon) }} />
                <ConfirmAction action={deleteCoverageRuleAction} payload={{ id: r.id }} label="Quitar" variant="ghost" title="Quitar grupo" message="Ya no se revisará este mínimo. Los horarios no cambian." />
              </div>
            ) : null),
          },
        ]} />
      </Section>
    </div>
  );
}
