"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui";
import { MONTHS_SHORT_ES } from "@/lib/dates";
import { dec, formatMXN, sum } from "@/lib/money";
import type { ActionResultLike } from "@/components/shared/entity-form";

export function BudgetGrid({ budgetId, categories, initial, editable, action }: {
  budgetId: string;
  categories: { id: string; name: string; kind: string }[];
  initial: Record<string, string>; // `${categoryId}:${month}` -> amount
  editable: boolean;
  action: (i: never) => Promise<ActionResultLike>;
}) {
  const router = useRouter();
  const [values, setValues] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const valid = (v: string) => !v || /^\d{1,12}(\.\d{1,2})?$/.test(v);
  const rowTotal = (c: string) => sum(Array.from({ length: 12 }, (_, i) => (valid(values[`${c}:${i + 1}`] ?? "") ? values[`${c}:${i + 1}`] || "0" : "0")));
  const colTotal = (m: number, kind: string) => sum(categories.filter((c) => c.kind === kind).map((c) => (valid(values[`${c.id}:${m}`] ?? "") ? values[`${c.id}:${m}`] || "0" : "0")));
  async function save() {
    if (Object.values(values).some((v) => !valid(v))) return void toast.error("Hay importes inválidos (use números con hasta 2 decimales, sin comas).");
    setBusy(true);
    const lines = Object.entries(values).filter(([, v]) => v && dec(v).gt(0)).map(([k, amount]) => { const [categoryId, m] = k.split(":"); return { categoryId: categoryId!, month: Number(m), amount }; });
    const r = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)({ budgetId, lines });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Presupuesto guardado.");
    router.refresh();
  }
  const section = (kind: string, title: string) => (
    <>
      <tr className="bg-canvas"><td colSpan={14} className="px-3 py-1.5 text-xs font-semibold uppercase text-muted">{title}</td></tr>
      {categories.filter((c) => c.kind === kind).map((c) => (
        <tr key={c.id}>
          <td className="sticky left-0 z-10 min-w-[220px] border-b border-r border-border bg-white px-3 py-1 text-sm">{c.name}</td>
          {Array.from({ length: 12 }, (_, i) => {
            const k = `${c.id}:${i + 1}`;
            return (
              <td key={k} className="border-b border-border p-0.5">
                <input aria-label={`${c.name} ${MONTHS_SHORT_ES[i]}`} disabled={!editable} inputMode="decimal" value={values[k] ?? ""} onChange={(e) => setValues({ ...values, [k]: e.target.value.trim() })}
                  className={`w-24 rounded px-1.5 py-1 text-right text-sm tabular-nums ${valid(values[k] ?? "") ? "border border-transparent hover:border-border focus:border-brand" : "border border-negative"} disabled:bg-transparent`} />
              </td>
            );
          })}
          <td className="border-b border-border px-2 text-right text-sm font-medium tabular-nums">{formatMXN(rowTotal(c.id), { suffix: false })}</td>
        </tr>
      ))}
      <tr className="font-semibold"><td className="sticky left-0 z-10 border-b border-r border-border bg-white px-3 py-1 text-sm">Total {title.toLowerCase()}</td>
        {Array.from({ length: 12 }, (_, i) => <td key={i} className="border-b border-border px-2 text-right text-sm tabular-nums">{formatMXN(colTotal(i + 1, kind), { suffix: false })}</td>)}
        <td className="border-b border-border px-2 text-right text-sm tabular-nums">{formatMXN(sum(Array.from({ length: 12 }, (_, i) => colTotal(i + 1, kind))), { suffix: false })}</td></tr>
    </>
  );
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="sticky left-0 z-10 bg-white px-3 py-2 text-left text-xs uppercase text-muted">Categoría</th>{MONTHS_SHORT_ES.map((m) => <th key={m} className="px-2 py-2 text-right text-xs uppercase text-muted">{m}</th>)}<th className="px-2 py-2 text-right text-xs uppercase text-muted">Total</th></tr></thead>
          <tbody>{section("INCOME", "Ingresos")}{section("EXPENSE", "Gastos")}</tbody>
        </table>
      </div>
      {editable && <div className="flex justify-end border-t border-border p-3"><Button onClick={save} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Guardar presupuesto</Button></div>}
    </div>
  );
}
