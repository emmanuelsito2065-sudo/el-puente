import { requirePage } from "@/server/context";
import { can, scopesFor, ORG } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, Pagination, listParams } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { CreateWithPasswordDialog } from "@/components/shared/temp-password";
import { createUserAction } from "@/app/actions/users";
import { branchOptions, employeeOptions, branchNameMap } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";
import { options } from "@/lib/labels";

export const metadata = { title: "Usuarios" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("users:view");
  const p = listParams(await searchParams, { sort: "name", dir: "asc" });
  const scopes = scopesFor(ctx, "users:view");
  const where = {
    organizationId: ctx.orgId,
    ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" as const } }, { email: { contains: p.q, mode: "insensitive" as const } }] } : {}),
    ...(p.get("estado") ? { status: p.get("estado") as "ACTIVE" | "SUSPENDED" } : {}),
    ...(scopes === ORG ? {} : { roles: { some: { branchId: { in: scopes } } } }),
  };
  const orderBy = p.sort === "lastLoginAt" ? { lastLoginAt: p.dir } : p.sort === "email" ? { email: p.dir } : { name: p.dir };
  const [users, total, roles, branchOpts, empOpts, bmap] = await Promise.all([
    db.user.findMany({ where, orderBy, skip: p.skip, take: p.pageSize, include: { roles: { include: { role: true } } } }),
    db.user.count({ where }),
    db.role.findMany({ where: { organizationId: ctx.orgId }, orderBy: { level: "desc" } }),
    branchOptions(ctx, "users:create", { includeCorporate: true }),
    employeeOptions(ctx),
    branchNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Un empleado puede tener expediente sin cuenta de acceso. Cree cuentas solo cuando sea necesario.</p>
        {can(ctx, "users:create") && (
          <CreateWithPasswordDialog
            title="Nuevo usuario"
            triggerLabel="Nuevo usuario"
            action={createUserAction}
            redirectBase="/configuracion/usuarios/"
            fields={[
              { name: "name", label: "Nombre completo", required: true },
              { name: "email", label: "Correo electrónico", type: "email", required: true },
              { name: "roleId", label: "Rol", type: "select", required: true, options: roles.map((r) => ({ value: r.id, label: r.name })) },
              { name: "branchId", label: "Ámbito del rol", type: "select", required: true, options: branchOpts, help: "Corporativo = toda la organización. Una sucursal limita el rol a esa sucursal." },
              { name: "employeeId", label: "Vincular a empleado", type: "select", options: empOpts, emptyLabel: "Sin vincular", full: true },
            ]}
          />
        )}
      </div>
      <ListFilters filters={[{ name: "q", label: "Buscar por nombre o correo", type: "search" }, { name: "estado", label: "Estado", type: "select", options: options("UserStatus") }]} />
      <DataTable
        rows={users}
        sort={{ key: p.sort, dir: p.dir }}
        baseQuery={p.query}
        rowHref={(u) => `/configuracion/usuarios/${u.id}`}
        empty={<EmptyState title="No se encontraron usuarios" />}
        columns={[
          { key: "name", header: "Nombre", sortable: true, cell: (u) => u.name },
          { key: "email", header: "Correo", sortable: true, cell: (u) => u.email },
          { key: "roles", header: "Roles", cell: (u) => u.roles.map((r) => `${r.role.name} (${r.branchId ? bmap.get(r.branchId) : "Corporativo"})`).join(", ") || "—" },
          { key: "lastLoginAt", header: "Último acceso", sortable: true, cell: (u) => formatDateTime(u.lastLoginAt) },
          { key: "status", header: "Estado", cell: (u) => <StatusBadge group="UserStatus" value={u.status} /> },
        ]}
      />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
