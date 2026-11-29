"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Pestañas de navegación dentro de un módulo. */
export function SubNav({ items, exact }: { items: { href: string; label: string }[]; exact?: string[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-border">
        {items.map((i) => {
          const active = exact?.includes(i.href) ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn("-mb-px inline-block border-b-2 px-3 py-2 text-sm transition-colors", active ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-ink")}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
