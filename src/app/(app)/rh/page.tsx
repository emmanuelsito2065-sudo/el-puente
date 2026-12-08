import { redirect } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge, Pagination, listParams, StatCard } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { createEmployeeAction } from "@/app/actions/hr";
import { branchOptions, branchNameMap, departmentOptions, positionOptions, employeeOptions, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { options, label } from "@/lib/labels";
import { employeeFields } from "./fields";
import { structureQuick } from "../organizacion/quick";

export const metadata = { title: "Recursos humanos" };

export default async function HRPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage(["hr:view", "hr:view_own"]);
  if (!can(ctx, "hr:view")) {
    if (ctx.user.employeeId) redirect(`/rh/empleados/${ctx.user.employeeId}`);
    redirect("/sin-acceso");
  }
  const p = listParams(await searchParams, { sort: "firstName", dir: "asc" });
  const st = p.get("estado");
  const where = {
    organizationId: ctx.orgId, ...branchScope(ctx, "hr:view"),
    ...(st ? { status: st as "ACTIVE" } : { status: { not: "TERMINATED" as const } }),
    ...(p.get("departamento") ? { departmentId: p.get("departamento") } : {}),
    ...(p.get("puesto") ? { positionId: p.get("puesto") } : {}),
    ...(p.q ? { OR: [{ firstName: { contains: p.q, mode: "insensitive" as const } }, { lastName: { contains: p.q, mode: "insensitive" as const } }, { employeeNumber: { contains: p.q, mode: "insensitive" as const } }, { email: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const sortMap: Record<string, object> = { firstName: { firstName: p.dir }, hireDate: { hireDate: p.dir }, employeeNumber: { employeeNumber: p.dir } };
  const scopeOnly = { organizationId: ctx.orgId, ...branchScope(ctx, "hr:view") };
  const [rows, total, bopts, bmap, dopts, popts, mopts, active, onLeave, newHires] = await Promise.all([
    db.employee.findMany({ where, orderBy: sortMap[p.sort] ?? { firstName: "asc" }, skip: p.skip, take: p.pageSize, include: { position: true, department: true } }),
    db.employee.count({ where }),
    branchOptions(ctx, "hr:create"),
    branchNameMap(ctx.orgId),
    departmentOptions(ctx.orgId),
    positionOptions(ctx.orgId),
    employeeOptions(ctx),
    db.employee.count({ where: { ...scopeOnly, status: "ACTIVE" } }),
    db.employee.count({ where: { ...scopeOnly, status: "ON_LEAVE" } }),
    db.employee.count({ where: { ...scopeOnly, hireDate: { gte: new Date(Date.now() - 90 * 86400000) } } }),
  ]);
  const canCreate = can(ctx, "hr:create");
  const quick = can(ctx, "structure:create") ? structureQuick({ branches: await branchOptions(ctx, "structure:create", { includeCorporate: true }), departments: dopts }) : undefined;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Recursos humanos"
        description="Expedientes digitales del personal, historial laboral, capacitación y documentos."
        actions={canCreate ? (
          <FormDialog wide title="Nuevo empleado" triggerLabel="Nuevo empleado" action={createEmployeeAction} redirectTo="/rh/empleados/" redirectWithId
            defaultValues={{ branchId: defaultBranchValue(ctx, "hr:create", false), employmentType: "FULL_TIME", hireDate: new Date().toISOString().slice(0, 10) }}
            fields={employeeFields({ branches: bopts, departments: dopts, positions: popts, managers: mopts, canPrivate: can(ctx, "hr:view_private"), canComp: can(ctx, "hr:edit_compensation"), quick })} />
        ) : null}
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <StatCard label="Personal activo" value={active} />
        <StatCard label="Con permiso / licencia" value={onLeave} />
        <StatCard label="Ingresos últimos 90 días" value={newHires} />
      </div>
      <Card>
        <ListFilters filters={[
          { name: "q", label: "Nombre, número o correo", type: "search" },
          { name: "estado", label: "Estado", type: "select", options: options("EmployeeStatus") },
          { name: "departamento", label: "Departamento", type: "select", options: dopts },
          { name: "puesto", label: "Puesto", type: "select", options: popts },
        ]} />
        <DataTable
          rows={rows}
          sort={{ key: p.sort, dir: p.dir }}
          baseQuery={p.query}
          rowHref={(e) => `/rh/empleados/${e.id}`}
          empty={<EmptyState title="No hay empleados que coincidan" description={canCreate ? "Registre empleados directamente o contrátelos desde una solicitud de empleo aprobada." : undefined} />}
          columns={[
            { key: "firstName", header: "Empleado", sortable: true, cell: (e) => fullName(e) },
            { key: "employeeNumber", header: "Número", sortable: true, cell: (e) => e.employeeNumber },
            { key: "pos", header: "Puesto", cell: (e) => e.position?.title ?? "—" },
            { key: "dep", header: "Departamento", cell: (e) => e.department?.name ?? "—" },
            { key: "br", header: "Sucursal", cell: (e) => bmap.get(e.branchId) },
            { key: "type", header: "Relación", cell: (e) => label("EmploymentType", e.employmentType) },
            { key: "hireDate", header: "Contratación", sortable: true, cell: (e) => formatDate(e.hireDate) },
            { key: "st", header: "Estado", cell: (e) => <StatusBadge group="EmployeeStatus" value={e.status} /> },
          ]}
        />
        <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
      </Card>
    </div>
  );
}
