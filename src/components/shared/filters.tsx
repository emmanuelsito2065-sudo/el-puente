"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";

export interface FilterDef {
  name: string;
  label: string;
  type: "search" | "select" | "date" | "month";
  options?: { value: string; label: string }[];
  /** Texto de la opción "todos" (por defecto "<label>: todos"). */
  allLabel?: string;
}

/** Barra de filtros: modifica los parámetros de la URL, que la página de servidor usa para consultar. */
export function ListFilters({ filters }: { filters: FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = React.useState(params.get("q") ?? "");

  const update = React.useCallback(
    (name: string, value: string) => {
      const p = new URLSearchParams(params.toString());
      if (value) p.set(name, value);
      else p.delete(name);
      p.delete("page");
      router.replace(`${pathname}?${p.toString()}`);
    },
    [params, pathname, router],
  );

  React.useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q && filters.some((f) => f.type === "search")) update("q", q);
    }, 350);
    return () => clearTimeout(t);
  }, [q, params, update, filters]);

  const active = filters.some((f) => params.get(f.type === "search" ? "q" : f.name));

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
      {filters.map((f) => {
        if (f.type === "search")
          return (
            <div key={f.name} className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input aria-label={f.label} placeholder={f.label} value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
            </div>
          );
        if (f.type === "select")
          return (
            <Select key={f.name} aria-label={f.label} value={params.get(f.name) ?? ""} onChange={(e) => update(f.name, e.target.value)} className="w-auto min-w-[150px]">
              <option value="">{f.allLabel ?? `${f.label}: todos`}</option>
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          );
        return (
          <label key={f.name} className="flex items-center gap-2 text-sm text-muted">
            {f.label}
            <Input type={f.type} value={params.get(f.name) ?? ""} onChange={(e) => update(f.name, e.target.value)} className="w-auto" />
          </label>
        );
      })}
      {active && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            router.replace(pathname);
          }}
        >
          <X /> Limpiar
        </Button>
      )}
    </div>
  );
}
