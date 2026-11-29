import { formValues } from "@/lib/form-values";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, listParams } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveDepartmentAction, archiveDepartmentAction } from "@/app/actions/structure";
import { departmentScope } from "@/modules/structure/service";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Departamentos" };

export default async function DepartmentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("structure:view");
  const p = listParams(await searchParams, { sort: "name", dir: "asc" });
  const showArchived = p.get("archivados") === "1";
  const where = { organizationId: ctx.orgId, ...departmentScope(ctx), archivedAt: showArchived ? { not: null } : null, ...(p.q ? { name: { contains: p.q, mode: "insensitive" as const } } : {}) };
  const [depts, all, bopts, bmap] = await Promise.all([
    db.department.findMany({ where, orderBy: { name: "asc" }, include: { parent: true, _count: { select: { positions: true, employees: { where: { status: { not: "TERMINATED" } } } } } } }),
    db.department.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, orderBy: { name: "asc" } }),
    branchOptions(ctx, "structure:create", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
  ]);
  const fields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true },
    { name: "code", label: "Clave" },
    { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true },
    { name: "parentId", label: "Depende de", type: "select", options: all.map((d) => ({ value: d.id, label: d.name })), emptyLabel: "Ninguno (nivel superior)" },
    { name: "description", label: "Descripción", type: "textarea" },
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Dirección general, administración, recursos humanos, finanzas, gerencias, áreas operativas…</p>
        {can(ctx, "structure:create") && <FormDialog title="Nuevo departamento" triggerLabel="Nuevo departamento" action={saveDepartmentAction} fields={fields} defaultValues={{ branchId: defaultBranchValue(ctx, "structure:create") }} />}
      </div>
      <ListFilters filters={[{ name: "q", label: "Buscar departamento", type: "search" }, { name: "archivados", label: "Mostrar", type: "select", options: [{ value: "1", label: "Archivados" }] }]} />
      <DataTable
        rows={depts}
        empty={<EmptyState title={showArchived ? "No hay departamentos archivados" : "Aún no hay departamentos"} description="Registre los departamentos y áreas de la empresa para organizar puestos y personal." />}
        columns={[
          { key: "name", header: "Departamento", cell: (d) => <span className="font-medium">{d.name}</span> },
          { key: "code", header: "Clave", cell: (d) => d.code ?? "—" },
          { key: "parent", header: "Depende de", cell: (d) => d.parent?.name ?? "—" },
          { key: "scope", header: "Ámbito", cell: (d) => branchLabel(bmap, d.branchId) },
          { key: "pos", header: "Puestos", align: "right", cell: (d) => d._count.positions },
          { key: "emp", header: "Personal", align: "right", cell: (d) => d._count.employees },
          {
            key: "act", header: "", cell: (d) => (
              <div className="flex justify-end gap-1">
                {can(ctx, "structure:edit", d.branchId) && !d.archivedAt && (
                  <FormDialog title="Editar departamento" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveDepartmentAction} fields={fields} hidden={{ id: d.id }}
                    defaultValues={formValues(d, fields, { branchId: d.branchId ?? "CORPORATE" })} />
                )}
                {can(ctx, d.archivedAt ? "structure:restore" : "structure:archive", d.branchId) && (
                  <ConfirmAction action={archiveDepartmentAction} payload={{ id: d.id, archived: !d.archivedAt }} label={d.archivedAt ? "Restaurar" : "Archivar"} title={d.archivedAt ? "Restaurar departamento" : "Archivar departamento"} message="El historial se conserva." variant="ghost" />
                )}
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
}
