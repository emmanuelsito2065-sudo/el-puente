import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, listParams } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { savePositionAction } from "@/app/actions/structure";
import { branchOptions, branchNameMap, branchLabel, departmentOptions, positionOptions, defaultBranchValue } from "@/server/services/lookups";
import { positionFields } from "./fields";

export const metadata = { title: "Descripción de puestos" };

export default async function PositionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("structure:view");
  const p = listParams(await searchParams);
  const dept = p.get("departamento");
  const where = {
    organizationId: ctx.orgId, archivedAt: p.get("archivados") === "1" ? { not: null } : null, ...branchScope(ctx, "structure:view", { corporateVisible: true }),
    ...(dept ? { departmentId: dept } : {}), ...(p.q ? { title: { contains: p.q, mode: "insensitive" as const } } : {}),
  };
  const [positions, bopts, bmap, dopts, popts] = await Promise.all([
    db.position.findMany({ where, orderBy: [{ title: "asc" }], include: { department: true, reportsTo: true, _count: { select: { employees: { where: { status: { not: "TERMINATED" } } }, responsibilities: true } } } }),
    branchOptions(ctx, "structure:create", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
    departmentOptions(ctx.orgId),
    positionOptions(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Abra un puesto para ver o escribir su objetivo, perfil y responsabilidades, y descargar el PDF para el colaborador.</p>
        {can(ctx, "structure:create") && (
          <FormDialog wide title="Nuevo puesto" triggerLabel="Nuevo puesto" action={savePositionAction} fields={positionFields(bopts, dopts, popts)} defaultValues={{ branchId: defaultBranchValue(ctx, "structure:create"), headcount: "1" }} redirectTo="/organizacion/puestos/" redirectWithId />
        )}
      </div>
      <ListFilters filters={[{ name: "q", label: "Buscar puesto", type: "search" }, { name: "departamento", label: "Departamento", type: "select", options: dopts }, { name: "archivados", label: "Mostrar", type: "select", options: [{ value: "1", label: "Archivados" }] }]} />
      <DataTable
        rows={positions}
        rowHref={(x) => `/organizacion/puestos/${x.id}`}
        empty={<EmptyState title="Aún no hay puestos" description="Registre los puestos de la empresa y su superior inmediato para construir el organigrama." />}
        columns={[
          { key: "t", header: "Puesto", cell: (x) => x.title },
          { key: "d", header: "Departamento", cell: (x) => x.department?.name ?? "—" },
          { key: "r", header: "Jefe directo", cell: (x) => x.reportsTo?.title ?? "—" },
          { key: "s", header: "Sucursal", cell: (x) => branchLabel(bmap, x.branchId) },
          { key: "o", header: "Ocupadas / plazas", align: "right", cell: (x) => `${x._count.employees} / ${x.headcount}` },
          { key: "resp", header: "Responsabilidades", align: "right", cell: (x) => x._count.responsibilities },
          { key: "ok", header: "Descripción", cell: (x) => (x.objective && x.requirements && x._count.responsibilities ? "Completa" : "Pendiente") },
        ]}
      />
    </Card>
  );
}
