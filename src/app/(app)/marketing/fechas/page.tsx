import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveCommercialDateAction } from "@/app/actions/content";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formValues } from "@/lib/form-values";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Calendario comercial" };

export default async function CommercialDatesPage() {
  const ctx = await requirePage("marketing:view");
  const [rows, bopts, bmap] = await Promise.all([
    db.commercialDate.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "marketing:view", { corporateVisible: true }) }, orderBy: { date: "asc" } }),
    branchOptions(ctx, "marketing:create", { includeCorporate: true }), branchNameMap(ctx.orgId),
  ]);
  const fields: FieldDef[] = [{ name: "name", label: "Fecha comercial", required: true, placeholder: "P. ej. Día del Niño, regreso a clases, fiestas patrias" }, { name: "date", label: "Fecha", type: "date", required: true }, { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true }, { name: "notes", label: "Notas", type: "textarea" }];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Fechas importantes para planear campañas y promociones. Aparecen también en el calendario empresarial.</p>
        {can(ctx, "marketing:create") && <FormDialog title="Nueva fecha comercial" triggerLabel="Agregar fecha" action={saveCommercialDateAction} fields={fields} defaultValues={{ branchId: defaultBranchValue(ctx, "marketing:create") }} />}
      </div>
      <DataTable rows={rows} empty={<EmptyState title="Sin fechas registradas" />} columns={[
        { key: "d", header: "Fecha", cell: (r) => formatDate(r.date) }, { key: "n", header: "Nombre", cell: (r) => r.name }, { key: "b", header: "Ámbito", cell: (r) => branchLabel(bmap, r.branchId) },
        { key: "o", header: "Notas", cell: (r) => <span className="text-xs text-muted">{r.notes}</span> },
        { key: "x", header: "", cell: (r) => (can(ctx, "marketing:edit", r.branchId) ? <FormDialog title="Editar fecha" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveCommercialDateAction} hidden={{ id: r.id }} fields={fields} defaultValues={formValues(r, fields, { branchId: r.branchId ?? "CORPORATE" })} /> : null) },
      ]} />
    </Card>
  );
}
