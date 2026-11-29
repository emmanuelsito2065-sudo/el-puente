import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, PageHeader } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ResetPasswordButton } from "@/components/shared/temp-password";
import { HistoryPanel } from "@/components/shared/history";
import { assignRoleAction, removeRoleAction, setUserStatusAction, resetPasswordAction, linkEmployeeAction } from "@/app/actions/users";
import { branchOptions, branchNameMap, employeeOptions } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";
import { fullName } from "@/lib/utils";

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("users:view");
  const { id } = await params;
  const u = await db.user.findFirst({ where: { id, organizationId: ctx.orgId }, include: { roles: { include: { role: true } }, employee: true } });
  if (!u) notFound();
  const [roles, branchOpts, bmap, empOpts] = await Promise.all([
    db.role.findMany({ where: { organizationId: ctx.orgId }, orderBy: { level: "desc" } }),
    branchOptions(ctx, "users:manage", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
    employeeOptions(ctx),
  ]);
  const canManage = can(ctx, "users:manage");
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/configuracion/usuarios", label: "Usuarios" }}
        title={u.name}
        description={u.email}
        actions={
          <>
            <StatusBadge group="UserStatus" value={u.status} />
            {canManage && u.id !== ctx.user.id && <ResetPasswordButton action={resetPasswordAction} userId={u.id} />}
            {canManage && u.id !== ctx.user.id && (u.status === "ACTIVE" ? (
              <ConfirmAction action={setUserStatusAction} payload={{ id: u.id, status: "SUSPENDED" }} label="Suspender" title="Suspender usuario" message="El usuario no podrá iniciar sesión y se cerrarán sus sesiones. Su historial se conserva." reason variant="danger" />
            ) : (
              <ConfirmAction action={setUserStatusAction} payload={{ id: u.id, status: "ACTIVE" }} label="Reactivar" title="Reactivar usuario" message="El usuario podrá volver a iniciar sesión." />
            ))}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Cuenta">
            <DetailList
              items={[
                { label: "Último acceso", value: formatDateTime(u.lastLoginAt) },
                { label: "Creado", value: formatDateTime(u.createdAt) },
                { label: "Debe cambiar contraseña", value: u.mustChangePassword ? "Sí" : "No" },
                { label: "Bloqueado hasta", value: u.lockedUntil && u.lockedUntil > new Date() ? formatDateTime(u.lockedUntil) : "No bloqueado" },
                { label: "Empleado vinculado", value: u.employee ? <Link className="text-brand hover:underline" href={`/rh/empleados/${u.employee.id}`}>{fullName(u.employee)}</Link> : "Sin vincular" },
              ]}
            />
            {can(ctx, "users:edit", null) && (
              <div className="mt-4">
                <FormDialog title="Vincular empleado" triggerLabel="Cambiar vínculo con empleado" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={linkEmployeeAction} hidden={{ userId: u.id }} defaultValues={{ employeeId: u.employeeId ?? "" }} columns={1}
                  fields={[{ name: "employeeId", label: "Empleado", type: "select", options: empOpts, emptyLabel: "Sin vincular" }]} />
              </div>
            )}
          </Section>
          <Section
            title="Roles asignados"
            description="Cada rol aplica en un ámbito: toda la organización o una sucursal específica."
            actions={canManage ? (
              <FormDialog title="Asignar rol" triggerLabel="Asignar rol" triggerSize="sm" action={assignRoleAction} hidden={{ userId: u.id }} columns={1}
                fields={[
                  { name: "roleId", label: "Rol", type: "select", required: true, options: roles.map((r) => ({ value: r.id, label: r.name })) },
                  { name: "branchId", label: "Ámbito", type: "select", required: true, options: branchOpts },
                ]} />
            ) : null}
          >
            {u.roles.length === 0 ? <p className="text-sm text-muted">Sin roles: el usuario no tiene acceso a ningún módulo.</p> : (
              <ul className="divide-y divide-border">
                {u.roles.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-sm"><Link href={`/configuracion/roles/${r.roleId}`} className="font-medium hover:text-brand">{r.role.name}</Link> · <span className="text-muted">{r.branchId ? bmap.get(r.branchId) : "Toda la organización"}</span></span>
                    {canManage && u.id !== ctx.user.id && <ConfirmAction action={removeRoleAction} payload={{ id: r.id }} label="Retirar" title="Retirar rol" message="El usuario perderá los permisos de este rol en ese ámbito y se cerrarán sus sesiones." variant="ghost" />}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <Section title="Historial"><HistoryPanel entityType="User" entityId={u.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
