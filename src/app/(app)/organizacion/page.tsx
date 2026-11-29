import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Section, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { OrgTree } from "@/components/shared/org-tree";
import { buildOrgChart } from "@/modules/structure/service";
import { saveSnapshotAction } from "@/app/actions/structure";
import { branchNameMap } from "@/server/services/lookups";

export const metadata = { title: "Organigrama" };

export default async function OrgChartPage() {
  const ctx = await requirePage("structure:view");
  const [roots, bmap] = await Promise.all([buildOrgChart(ctx, ctx.activeBranchId), branchNameMap(ctx.orgId)]);
  return (
    <Section
      title={ctx.activeBranchId ? `Organigrama — ${bmap.get(ctx.activeBranchId)}` : "Organigrama corporativo"}
      description="Se genera en tiempo real a partir de los puestos, sus superiores inmediatos y los empleados asignados. Use el selector de sucursal para ver el organigrama de una sucursal."
      actions={can(ctx, "structure:edit", ctx.activeBranchId) ? (
        <FormDialog title="Guardar versión del organigrama" triggerLabel="Guardar versión" triggerVariant="secondary" columns={1} action={saveSnapshotAction} hidden={{ branchId: ctx.activeBranchId }}
          fields={[{ name: "label", label: "Etiqueta de la versión", required: true, placeholder: "P. ej. Estructura al cierre de 2026" }]} />
      ) : null}
    >
      {roots.length === 0 ? (
        <EmptyState title="Aún no hay puestos registrados" description="Cree departamentos y puestos, y defina el superior inmediato de cada puesto para construir el organigrama." />
      ) : (
        <OrgTree roots={roots} bmap={bmap} />
      )}
    </Section>
  );
}
