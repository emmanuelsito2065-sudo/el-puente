import { redirect } from "next/navigation";
import { requireUser } from "@/server/context";
import { accessibleBranches, can, hasOrgScope } from "@/server/authz";
import { db } from "@/server/db";
import { NAV } from "@/components/layout/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { setActiveBranch, logoutAction } from "@/app/actions/session";
import { DEFAULT_ROLES } from "@/lib/permissions";
import { headers } from "next/headers";
import { resolveLogo, logoUrl } from "@/modules/organization/logo";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();
  const path = (await headers()).get("x-pathname") ?? "";
  if (ctx.user.mustChangePassword && !path.startsWith("/cuenta")) redirect("/cuenta?forzar=1");

  const [branches, unread, roles] = await Promise.all([
    accessibleBranches(ctx),
    db.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
    db.role.findMany({ where: { organizationId: ctx.orgId, key: { in: ctx.roleKeys } }, select: { name: true } }),
  ]);
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.perms.some((p) => can(ctx, p))) })).filter((g) => g.items.length);
  const roleNames = roles.map((r) => r.name).join(", ") || DEFAULT_ROLES.find((r) => ctx.roleKeys.includes(r.key))?.name || "Sin rol";
  // Logo del ámbito activo: el de la sucursal seleccionada o, en consolidado / sin logo propio, el de la empresa.
  const activeBranch = ctx.activeBranchId ? branches.find((b) => b.id === ctx.activeBranchId) : null;
  const logoMeta = await resolveLogo(ctx.orgId, activeBranch?.id ?? null);
  const brand = {
    logoUrl: logoUrl(activeBranch?.id ?? null, logoMeta),
    scopeName: activeBranch ? activeBranch.name.replace("Dulcería y Abarrotes El Puente — ", "") : "Toda la empresa",
  };

  return (
    <div className="min-h-screen">
      <Sidebar groups={nav} brand={brand} />
      <div className="lg:pl-64">
        <Topbar
          user={{ name: ctx.user.name, email: ctx.user.email, roles: roleNames }}
          branches={branches.map((b) => ({ id: b.id, name: b.name, status: b.status }))}
          activeBranchId={ctx.activeBranchId}
          canConsolidate={hasOrgScope(ctx)}
          unread={unread}
          nav={nav}
          setBranch={setActiveBranch}
          logout={logoutAction}
          brand={brand}
        />
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
