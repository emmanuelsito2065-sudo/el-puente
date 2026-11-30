import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveChecklistTemplateAction, scheduleRunAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, branchLabel, userOptions, defaultBranchValue } from "@/server/services/lookups";
import { options, label } from "@/lib/labels";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Listas de verificación" };

export default async function ChecklistsPage() {
  const ctx = await requirePage("quality:view");
  const [rows, bopts, runBranches, bmap, uopts] = await Promise.all([
    db.checklistTemplate.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "quality:view", { corporateVisible: true }) }, orderBy: { name: "asc" }, include: { items: { orderBy: { sortOrder: "asc" } }, _count: { select: { runs: true } } } }),
    branchOptions(ctx, "quality:create", { includeCorporate: true }), branchOptions(ctx, "quality:create"), branchNameMap(ctx.orgId), userOptions(ctx),
  ]);
  const fields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true }, { name: "area", label: "Área", placeholder: "Cremería, frutas y verduras, piso de venta…" },
    { name: "branchId", label: "Aplica a", type: "select", options: bopts, required: true, help: "Corporativo: disponible para todas las sucursales." },
    { name: "frequency", label: "Frecuencia sugerida", type: "select", options: options("Frequency"), required: true },
    { name: "itemsText", label: "Puntos de verificación (uno por línea)", type: "textarea", rows: 10, required: true },
    { name: "description", label: "Descripción", type: "textarea", rows: 2 }, { name: "isActive", label: "Activa", type: "checkbox", placeholder: "Lista activa" },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Configurables por área o sucursal. Los puntos ya usados en revisiones se conservan para no alterar resultados históricos.</p>
        {can(ctx, "quality:create") && <FormDialog wide title="Nueva lista de verificación" triggerLabel="Nueva lista" action={saveChecklistTemplateAction} fields={fields} defaultValues={{ frequency: "WEEKLY", isActive: true, branchId: defaultBranchValue(ctx, "quality:create") }} />}
      </div>
      <DataTable rows={rows} empty={<EmptyState title="Sin listas de verificación" description="Cree listas para revisar limpieza, cadena de frío, seguridad, apertura y cierre, etc." />} columns={[
        { key: "n", header: "Lista", cell: (t) => <div><p className="font-medium">{t.name}</p><p className="text-xs text-muted">{t.area}</p></div> },
        { key: "f", header: "Frecuencia", cell: (t) => label("Frequency", t.frequency) }, { key: "b", header: "Aplica a", cell: (t) => branchLabel(bmap, t.branchId) },
        { key: "i", header: "Puntos", align: "right", cell: (t) => t.items.length }, { key: "r", header: "Revisiones", align: "right", cell: (t) => t._count.runs },
        { key: "s", header: "Estado", cell: (t) => (t.isActive ? <Badge tone="positive">Activa</Badge> : <Badge>Inactiva</Badge>) },
        {
          key: "x", header: "", cell: (t) => (
            <div className="flex gap-1">
              {t.isActive && can(ctx, "quality:create") && <FormDialog title={`Programar revisión: ${t.name}`} triggerLabel="Programar" triggerIcon="none" triggerSize="sm" action={scheduleRunAction} hidden={{ templateId: t.id }} columns={1}
                defaultValues={{ scheduledFor: new Date().toISOString().slice(0, 10), branchId: t.branchId ?? ctx.activeBranchId ?? "" }}
                fields={[{ name: "branchId", label: "Sucursal", type: "select", options: t.branchId ? runBranches.filter((b) => b.value === t.branchId) : runBranches, required: true }, { name: "scheduledFor", label: "Fecha", type: "date", required: true }, { name: "assignedUserId", label: "Responsable", type: "select", options: uopts, emptyLabel: "—" }]} />}
              {can(ctx, "quality:edit", t.branchId) && <FormDialog wide title="Editar lista" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveChecklistTemplateAction} hidden={{ id: t.id }} fields={fields}
                defaultValues={{ name: t.name, area: t.area ?? "", branchId: t.branchId ?? "CORPORATE", frequency: t.frequency, itemsText: t.items.map((i) => i.text).join("\n"), description: t.description ?? "", isActive: t.isActive }} />}
            </div>
          ),
        },
      ]} />
    </Card>
  );
}
