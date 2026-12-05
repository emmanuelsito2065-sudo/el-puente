"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, CalendarDays, ChevronDown, LogOut, Search, KeyRound, Building } from "lucide-react";
import { toast } from "sonner";
import { initials } from "@/lib/utils";
import type { NavGroup } from "@/components/layout/nav";
import { MobileNav, type BrandInfo } from "@/components/layout/sidebar";

type Act = (i: never) => Promise<{ ok: boolean; error?: string }>;

export function Topbar({ user, branches, activeBranchId, canConsolidate, unread, nav, setBranch, logout, brand }: {
  user: { name: string; email: string; roles: string };
  branches: { id: string; name: string; status: string }[];
  activeBranchId: string | null;
  canConsolidate: boolean;
  unread: number;
  nav: NavGroup[];
  setBranch: Act;
  logout: Act;
  brand?: BrandInfo;
}) {
  const router = useRouter();
  const [q, setQ] = React.useState("");

  async function changeBranch(id: string) {
    const r = await (setBranch as unknown as (i: unknown) => Promise<{ ok: boolean; error?: string }>)({ branchId: id });
    if (!r.ok) toast.error(r.error ?? "No fue posible cambiar de sucursal.");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-6">
      <MobileNav groups={nav} brand={brand} />
      <div className="flex min-w-0 items-center gap-2">
        <Building className="hidden h-4 w-4 text-muted sm:block" />
        <label htmlFor="branch-selector" className="sr-only">Sucursal</label>
        <select
          id="branch-selector"
          value={activeBranchId ?? "all"}
          onChange={(e) => changeBranch(e.target.value)}
          className="h-9 max-w-[150px] truncate rounded-md border border-border bg-white px-2 text-sm font-medium sm:max-w-[320px]"
        >
          {canConsolidate && <option value="all">Toda la empresa (consolidado)</option>}
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name.replace("Dulcería y Abarrotes El Puente — ", "")}{b.status !== "ACTIVE" ? " (suspendida)" : ""}
            </option>
          ))}
        </select>
      </div>
      <form
        role="search"
        className="relative ml-auto hidden max-w-md flex-1 md:block"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim().length >= 2) router.push(`/buscar?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empleados, tareas, proveedores, documentos…" aria-label="Búsqueda global" className="input-base h-9 pl-8" />
      </form>
      <div className="ml-auto flex items-center gap-1 md:ml-0">
        <Link href="/buscar" className="rounded-md p-2 text-muted hover:bg-canvas hover:text-ink md:hidden" aria-label="Buscar"><Search className="h-5 w-5" /></Link>
        <Link href="/calendario" className="rounded-md p-2 text-muted hover:bg-canvas hover:text-ink" aria-label="Calendario"><CalendarDays className="h-5 w-5" /></Link>
        <Link href="/notificaciones" className="relative rounded-md p-2 text-muted hover:bg-canvas hover:text-ink" aria-label={`Notificaciones${unread ? ` (${unread} sin leer)` : ""}`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="ml-1 flex items-center gap-2 rounded-md p-1 hover:bg-canvas" aria-label="Menú de usuario">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">{initials(user.name)}</span>
            <span className="hidden text-left leading-tight lg:block">
              <span className="block max-w-[160px] truncate text-sm font-medium">{user.name}</span>
              <span className="block max-w-[160px] truncate text-[11px] text-muted">{user.roles}</span>
            </span>
            <ChevronDown className="hidden h-4 w-4 text-muted lg:block" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-[220px] rounded-md border border-border bg-white p-1 shadow-lg">
              <div className="px-2 py-2">
                <p className="text-sm font-medium">{user.name}</p>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
              <DropdownMenu.Separator className="my-1 h-px bg-border" />
              <DropdownMenu.Item asChild>
                <Link href="/cuenta" className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none hover:bg-canvas data-[highlighted]:bg-canvas">
                  <KeyRound className="h-4 w-4" /> Mi cuenta y contraseña
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={async () => {
                  await (logout as unknown as (i: unknown) => Promise<unknown>)({});
                  router.push("/login");
                  router.refresh();
                }}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-negative outline-none data-[highlighted]:bg-negative-soft"
              >
                <LogOut className="h-4 w-4" /> Cerrar sesión
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
