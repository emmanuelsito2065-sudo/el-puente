import { requireUser } from "@/server/context";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList } from "@/components/shared/page";
import { EntityForm } from "@/components/shared/entity-form";
import { changePasswordAction } from "@/app/actions/session";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Mi cuenta" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ forzar?: string }> }) {
  const ctx = await requireUser();
  const sp = await searchParams;
  const user = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id }, include: { roles: { include: { role: true } }, sessions: { orderBy: { lastSeenAt: "desc" }, take: 5 } } });
  const branchNames = new Map((await db.branch.findMany({ where: { organizationId: ctx.orgId } })).map((b) => [b.id, b.name]));
  return (
    <div className="space-y-6">
      <PageHeader title="Mi cuenta" description="Datos de acceso, roles asignados y seguridad de su cuenta." />
      {(sp.forzar || user.mustChangePassword) && (
        <div role="alert" className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">Debe cambiar su contraseña antes de continuar.</div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Datos de la cuenta">
          <DetailList
            items={[
              { label: "Nombre", value: user.name },
              { label: "Correo", value: user.email },
              { label: "Último acceso", value: formatDateTime(user.lastLoginAt) },
              { label: "Roles", full: true, value: user.roles.map((r) => `${r.role.name} — ${r.branchId ? branchNames.get(r.branchId) : "Toda la organización"}`).join("; ") || "Sin roles" },
            ]}
          />
          <h3 className="mb-2 mt-6 text-sm font-semibold">Sesiones recientes</h3>
          <ul className="space-y-1 text-xs text-muted">
            {user.sessions.map((s) => (
              <li key={s.id}>{formatDateTime(s.lastSeenAt)} · {s.ip ?? "IP desconocida"} · {(s.userAgent ?? "").slice(0, 60)}</li>
            ))}
          </ul>
        </Section>
        <Section title="Cambiar contraseña" description="Mínimo 10 caracteres con mayúscula, minúscula y número. Al cambiarla se cierran sus otras sesiones.">
          <EntityForm
            columns={1}
            action={changePasswordAction}
            submitLabel="Actualizar contraseña"
            successMessage="Contraseña actualizada."
            redirectTo="/panel"
            fields={[
              { name: "current", label: "Contraseña actual", type: "password", required: true },
              { name: "next", label: "Nueva contraseña", type: "password", required: true },
              { name: "confirm", label: "Confirmar nueva contraseña", type: "password", required: true },
            ]}
          />
        </Section>
      </div>
    </div>
  );
}
