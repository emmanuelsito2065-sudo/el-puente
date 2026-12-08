"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pestañas de navegación dentro de un módulo. */
export function SubNav({ items, exact, more }: { items: { href: string; label: string }[]; exact?: string[]; more?: { href: string; label: string; help?: string }[] }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLLIElement>(null);
  React.useEffect(() => { setOpen(false); }, [pathname]);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const moreActive = more?.some((m) => pathname === m.href || pathname.startsWith(`${m.href}/`));
  return (
    <nav aria-label="Secciones" className={cn("-mx-4 px-4 sm:mx-0 sm:px-0", more?.length ? "" : "overflow-x-auto")}>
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
        {more && more.length > 0 && (
          <li ref={ref} className="relative ml-auto">
            <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}
              className={cn("-mb-px inline-flex items-center gap-1 border-b-2 px-3 py-2 text-sm transition-colors", moreActive ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-ink")}>
              Más opciones <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {open && (
              <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-64 rounded-md border border-border bg-white py-1 shadow-lg">
                {more.map((m) => (
                  <Link key={m.href} role="menuitem" href={m.href} className="block px-3 py-2 text-sm hover:bg-canvas">
                    <span className="block font-medium text-ink">{m.label}</span>
                    {m.help && <span className="block text-xs text-muted">{m.help}</span>}
                  </Link>
                ))}
              </div>
            )}
          </li>
        )}
      </ul>
    </nav>
  );
}
