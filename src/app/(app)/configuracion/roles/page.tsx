import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveRoleAction } from "@/app/actions/users";

export const metadata = { title: "Roles y permisos" };

export default async function RolesPage() {
  const ctx = await requirePage("users:view");
  const roles = await db.role.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ isSystem: "desc" }, { level: "desc" }], include: { _count: { select: { permissions: true, users: true } } } });
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Los roles del sistema se sincronizan con el catálogo. Para ajustes, cree un rol personalizado.</p>
        {can(ctx, "users:manage", null) && (
          <FormDialog title="Nuevo rol personalizado" triggerLabel="Nuevo rol" action={saveRoleAction} redirectTo="/configuracion/roles/" redirectWithId
            defaultValues={{ level: "20" }}
            fields={[
              { name: "name", label: "Nombre", required: true },
              { name: "level", label: "Nivel de responsabilidad (1-99)", type: "number", min: 1, max: 99, required: true },
              { name: "description", label: "Descripción", type: "textarea" },
            ]} />
        )}
      </div>
      <DataTable
        rows={roles}
        rowHref={(r) => `/configuracion/roles/${r.id}`}
        empty={<EmptyState title="Sin roles" />}
        columns={[
          { key: "name", header: "Rol", cell: (r) => r.name },
          { key: "type", header: "Tipo", cell: (r) => (r.isSystem ? <Badge tone="info">Sistema</Badge> : <Badge>Personalizado</Badge>) },
          { key: "level", header: "Nivel", align: "right", cell: (r) => r.level },
          { key: "perms", header: "Permisos", align: "right", cell: (r) => r._count.permissions },
          { key: "users", header: "Asignaciones", align: "right", cell: (r) => r._count.users },
          { key: "desc", header: "Descripción", cell: (r) => <span className="text-muted">{r.description}</span> },
        ]}
      />
    </Card>
  );
}
