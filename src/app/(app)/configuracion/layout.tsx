import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { SubNav } from "@/components/shared/subnav";

export default async function ConfigLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage(["settings:view", "users:view", "audit:view", "backups:view"]);
  const items = [
    can(ctx, "settings:view") && { href: "/configuracion/parametros", label: "Parámetros" },
    can(ctx, "users:view") && { href: "/configuracion/usuarios", label: "Usuarios" },
    can(ctx, "users:view") && { href: "/configuracion/roles", label: "Roles y permisos" },
    can(ctx, "settings:view") && { href: "/configuracion/catalogos", label: "Catálogos" },
    can(ctx, "audit:view") && { href: "/configuracion/auditoria", label: "Auditoría" },
    can(ctx, "backups:view") && { href: "/configuracion/respaldos", label: "Respaldos y sistema" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">Seguridad y configuración</h1>
        <p className="mt-1 text-sm text-muted">Usuarios, roles, parámetros corporativos y por sucursal, auditoría y respaldos.</p>
      </div>
      <SubNav items={items} />
      {children}
    </div>
  );
}
