"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Building2, BadgeCheck, Target, LineChart, Network, Users, UserPlus, Clock, ListChecks, Award, Wallet, Megaphone,
  Truck, CalendarDays, KanbanSquare, MessagesSquare, FileCheck2, Wrench, ShieldCheck, FolderOpen, Settings, Circle, Menu, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavGroup } from "@/components/layout/nav";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard, Building2, BadgeCheck, Target, LineChart, Network, Users, UserPlus, Clock, ListChecks, Award, Wallet, Megaphone,
  Truck, CalendarDays, KanbanSquare, MessagesSquare, FileCheck2, Wrench, ShieldCheck, FolderOpen, Settings,
};
const Icons = { Menu, X };

function Icon({ name }: { name: string }) {
  const C = ICONS[name] ?? Circle;
  return <C className="h-4 w-4 shrink-0" />;
}

function NavLinks({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegación principal" className="space-y-5">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const active = pathname === i.href || pathname.startsWith(`${i.href}/`);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                      active ? "bg-brand-50 font-medium text-brand" : "text-gray-600 hover:bg-canvas hover:text-ink",
                    )}
                  >
                    <Icon name={i.icon} />
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export interface BrandInfo {
  /** URL del logo del ámbito activo (sucursal o empresa) o null. */
  logoUrl: string | null;
  /** Nombre corto del ámbito activo, p. ej. "Sucursal Juárez" o "Toda la empresa". */
  scopeName: string;
}

function Brand({ brand }: { brand?: BrandInfo }) {
  return (
    <Link href="/panel" className="flex min-w-0 items-center gap-2.5 px-3">
      {brand?.logoUrl ? (
        <span className="flex h-10 w-14 shrink-0 items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brand.logoUrl} alt="Logo" className="max-h-10 max-w-14 object-contain" />
        </span>
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">EP</span>
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-semibold text-ink">El Puente</span>
        <span className="block truncate text-[11px] text-muted">{brand?.scopeName ?? "Business Management"}</span>
      </span>
    </Link>
  );
}

export function Sidebar({ groups, brand }: { groups: NavGroup[]; brand?: BrandInfo }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-white lg:flex">
      <div className="flex h-16 items-center border-b border-border">
        <Brand brand={brand} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <NavLinks groups={groups} />
      </div>
      <p className="border-t border-border px-6 py-3 text-[11px] text-muted">Dulcería y Abarrotes El Puente</p>
    </aside>
  );
}

export function MobileNav({ groups, brand }: { groups: NavGroup[]; brand?: BrandInfo }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  React.useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button type="button" className="rounded-md p-2 text-ink hover:bg-canvas lg:hidden" aria-label="Abrir menú" onClick={() => setOpen(true)}>
        <Icons.Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border pr-3">
              <Brand brand={brand} />
              <button type="button" onClick={() => setOpen(false)} className="rounded-md p-2 hover:bg-canvas" aria-label="Cerrar menú">
                <Icons.X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <NavLinks groups={groups} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
