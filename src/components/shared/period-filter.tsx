"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui";
import { MONTHS_ES, SYSTEM_YEARS, clampSystemYear } from "@/lib/dates";

/** Selector de periodo (año y mes) que actualiza la URL. */
export function PeriodFilter({ allowAllMonths = true, branches }: { allowAllMonths?: boolean; branches?: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = new Date();
  const year = String(clampSystemYear(Number(params.get("anio") ?? now.getUTCFullYear())));
  const month = params.get("mes") ?? String(now.getUTCMonth() + 1);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.replace(`${pathname}?${p.toString()}`);
  };
  const years = SYSTEM_YEARS.map(String);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Año" value={year} onChange={(e) => set("anio", e.target.value)} className="w-auto">{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select>
      <Select aria-label="Mes" value={month} onChange={(e) => set("mes", e.target.value)} className="w-auto">
        {allowAllMonths && <option value="todos">Todo el año</option>}
        {MONTHS_ES.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
      </Select>
      {branches && (
        <Select aria-label="Sucursal" value={params.get("sucursal") ?? ""} onChange={(e) => set("sucursal", e.target.value)} className="w-auto">
          <option value="">Según selector superior</option>
          {branches.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </Select>
      )}
    </div>
  );
}
