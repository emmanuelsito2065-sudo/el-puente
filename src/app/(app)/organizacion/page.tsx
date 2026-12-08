import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { PdfButton } from "@/components/shared/pdf-button";
import { OrgChart } from "@/components/structure/org-chart";
import { buildOrgChart } from "@/modules/structure/service";
import {
  saveSnapshotAction, addPositionUnderAction, editChartPositionAction, moveChartPositionAction, archivePositionAction, unassignFromPositionAction,
} from "@/app/actions/structure";
import { branchNameMap, departmentOptions, employeeOptions } from "@/server/services/lookups";

export const metadata = { title: "Organigrama" };

export default async function OrgChartPage() {
  const ctx = await requirePage("structure:view");
  const branchId = ctx.activeBranchId;
  const canEdit = can(ctx, "structure:edit", branchId);
  const [roots, bmap, departments, employees, corporate] = await Promise.all([
    buildOrgChart(ctx, branchId),
    branchNameMap(ctx.orgId),
    departmentOptions(ctx.orgId),
    canEdit ? employeeOptions(ctx, "structure:view", branchId) : Promise.resolve([]),
    db.position.findMany({ where: { organizationId: ctx.orgId, branchId: null, archivedAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
  ]);
  const title = branchId ? `Organigrama — ${bmap.get(branchId) ?? "Sucursal"}` : "Organigrama general";
  return (
    <Section
      title={title}
      info={branchId
        ? "Muestra solo los puestos y colaboradores de esta sucursal. Para ver toda la empresa, elija «Todas las sucursales» en el selector de arriba."
        : "Vista general: los puestos de la dirección (corporativos) y los jefes de cada sucursal. Elija una sucursal arriba para ver su organigrama completo."}
      description="Cada cuadro es un puesto: arriba la persona que lo ocupa (con su foto o iniciales) y abajo el puesto y su departamento. Los colores indican el nivel. Use ⋯ en un cuadro para agregar, editar, cambiar de jefe o quitar."
      actions={(
        <div className="flex flex-wrap gap-2">
          <PdfButton doc="organigrama" label="Descargar PDF" title="Organigrama en PDF" description="Se genera horizontal, con el logo, la sucursal y la fecha de hoy. Solo incluye la información de la vista actual." />
          {canEdit && (
            <FormDialog title="Guardar versión del organigrama" triggerLabel="Guardar versión" triggerVariant="secondary" columns={1} action={saveSnapshotAction} hidden={{ branchId }}
              description="Guarda una «foto» del organigrama de hoy para consultarla después en Más opciones → Versiones guardadas."
              fields={[{ name: "label", label: "Nombre de la versión", required: true, placeholder: "P. ej. Estructura a diciembre de 2026" }]} />
          )}
        </div>
      )}
    >
      <OrgChart
        roots={roots}
        canEdit={canEdit}
        chartBranchId={branchId}
        departments={departments}
        employees={employees}
        corporateBosses={corporate.map((p) => ({ value: p.id, label: p.title }))}
        actions={{ add: addPositionUnderAction, edit: editChartPositionAction, move: moveChartPositionAction, archive: archivePositionAction, unassign: unassignFromPositionAction }}
      />
    </Section>
  );
}
