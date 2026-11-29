import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section } from "@/components/shared/page";
import { EntityForm } from "@/components/shared/entity-form";
import { HistoryPanel } from "@/components/shared/history";
import { Badge } from "@/components/ui";
import { saveRoleAction } from "@/app/actions/users";
import { MODULES, permissionCatalog } from "@/lib/permissions";

export default async function RoleDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("users:view");
  const { id } = await params;
  const role = await db.role.findFirst({ where: { id, organizationId: ctx.orgId }, include: { permissions: { include: { permission: true } } } });
  if (!role) notFound();
  const held = new Set(role.permissions.map((p) => p.permission.key));
  const catalog = permissionCatalog();
  const editable = !role.isSystem && can(ctx, "users:manage", null);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/configuracion/roles", label: "Roles" }} title={role.name} description={role.description ?? undefined} actions={role.isSystem ? <Badge tone="info">Rol del sistema (solo lectura)</Badge> : null} />
      {editable ? (
        <Section title="Editar rol y permisos" description="Solo puede otorgar permisos que usted mismo posee a nivel organización. Los usuarios con este rol deberán iniciar sesión de nuevo.">
          <EntityForm
            action={saveRoleAction}
            hidden={{ id: role.id }}
            defaultValues={{ name: role.name, description: role.description ?? "", level: String(role.level), permissions: [...held] }}
            fields={[
              { name: "name", label: "Nombre", required: true },
              { name: "level", label: "Nivel (1-99)", type: "number", min: 1, max: 99, required: true },
              { name: "description", label: "Descripción", type: "textarea", rows: 2 },
              ...Object.entries(MODULES).map(([mod, def]) => ({
                name: "permissions", label: def.label, type: "multicheck" as const,
                options: catalog.filter((c) => c.module === mod).map((c) => ({ value: c.key, label: c.description.split(" — ")[0]! })),
              })),
            ]}
          />
        </Section>
      ) : (
        <Section title="Permisos del rol">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Object.entries(MODULES).map(([mod, def]) => {
              const perms = catalog.filter((c) => c.module === mod && held.has(c.key));
              if (!perms.length) return null;
              return (
                <div key={mod} className="rounded-md border border-border p-3">
                  <p className="text-sm font-semibold">{def.label}</p>
                  <ul className="mt-1 space-y-0.5 text-xs text-muted">{perms.map((p) => <li key={p.key}>• {p.description.split(" — ")[0]}</li>)}</ul>
                </div>
              );
            })}
          </div>
        </Section>
      )}
      <Section title="Historial"><HistoryPanel entityType="Role" entityId={role.id} orgId={ctx.orgId} /></Section>
    </div>
  );
}
