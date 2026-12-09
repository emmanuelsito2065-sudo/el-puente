"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/shared/info-tip";

type Level = "ok" | "warn" | "bad";
interface Half { level: Level; minTotal: number; rules: { name: string; need: number; minHave: number }[] }
export interface CoverageDay {
  date: string;
  label: string;
  summary: { morning: Half | null; afternoon: Half | null };
  slots: { label: string; level: Level; total: number; missing: string[] }[];
  alerts: { from: string; to: string; level: Level; text: string }[];
  suggestions: { rule: string; names: string[] }[];
}

const TONE: Record<Level, string> = {
  ok: "bg-positive-soft text-positive",
  warn: "bg-warning-soft text-warning",
  bad: "bg-negative-soft text-negative",
};
const BAR: Record<Level, string> = { ok: "bg-positive", warn: "bg-warning", bad: "bg-negative" };
const WORD: Record<Level, string> = { ok: "Cubierto", warn: "Falta gente", bad: "Sin cubrir" };

/** Resumen de cobertura: por día (mañana / tarde) y, del día elegido, la barra de cada media hora. */
export function CoveragePanel({ days, ruleNames, minStaff }: { days: CoverageDay[]; ruleNames: string[]; minStaff: number }) {
  const firstBad = days.findIndex((d) => d.alerts.length > 0);
  const [sel, setSel] = React.useState(firstBad >= 0 ? firstBad : 0);
  const day = days[sel]!;
  const half = (h: Half | null, row: number) => {
    if (!h) return <span className="text-xs text-muted">—</span>;
    const have = row < 0 ? h.minTotal : h.rules[row]?.minHave ?? 0;
    const need = row < 0 ? minStaff : h.rules[row]?.need ?? 0;
    const lvl: Level = have >= need ? "ok" : row < 0 || have === 0 ? "bad" : "warn";
    return <span className={cn("inline-block min-w-[42px] rounded px-1.5 py-0.5 text-center text-xs font-medium tabular-nums", TONE[lvl])}>{have}/{need}</span>;
  };
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="text-xs uppercase text-muted">
              <th className="w-52 px-3 py-2 text-left font-semibold">Grupo <span className="normal-case">(mínimo en el peor momento / requerido)</span></th>
              {days.map((d, i) => (
                <th key={d.date} className="px-2 py-2 text-left font-semibold">
                  <button type="button" onClick={() => setSel(i)} className={cn("rounded px-1 hover:text-brand", i === sel && "text-brand underline")}>{d.label}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[{ name: "Tienda (total)", row: -1 }, ...ruleNames.map((name, row) => ({ name, row }))].map((r) => (
              <tr key={r.name} className="border-t border-border">
                <td className="px-3 py-2 font-medium">{r.name}</td>
                {days.map((d) => (
                  <td key={d.date} className="px-2 py-2">
                    <div className="flex items-center gap-1.5"><span className="w-3 text-[10px] text-muted">M</span>{half(d.summary.morning, r.row)}</div>
                    <div className="mt-1 flex items-center gap-1.5"><span className="w-3 text-[10px] text-muted">T</span>{half(d.summary.afternoon, r.row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {ruleNames.length === 0 && <p className="px-3 pb-2 text-xs text-muted">Todavía no hay reglas por puesto (p. ej. «Cajeras: 2 en la mañana y 2 en la tarde»). Agréguelas en Más opciones → Configuración.</p>}
      </div>

      <div className="rounded-lg border border-border p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">Cada media hora del {day.label}</p>
          <InfoTip text="Cada cuadrito es media hora entre la apertura y el cierre. Verde: hay la gente necesaria. Amarillo: falta alguien en algún puesto. Rojo: la tienda o un puesto se queda sin nadie." />
          <div className="ml-auto flex gap-1">
            {days.map((d, i) => (
              <button key={d.date} type="button" onClick={() => setSel(i)} className={cn("rounded px-2 py-1 text-xs", i === sel ? "bg-ink text-white" : "bg-canvas hover:bg-gray-200")}>{d.label.split(" ")[0]}</button>
            ))}
          </div>
        </div>
        <div className="flex gap-0.5" role="list" aria-label="Cobertura por media hora">
          {day.slots.map((s) => (
            <div key={s.label} role="listitem" className="group relative flex-1" title={`${s.label} · ${s.total} persona(s) · ${WORD[s.level]}${s.missing.length ? ` · ${s.missing.join(", ")}` : ""}`}>
              <div className={cn("h-7 rounded-sm", BAR[s.level])} />
              <span className="mt-1 block text-center text-[10px] tabular-nums text-muted">{s.label.endsWith(":00") ? s.label.slice(0, 2) : ""}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-muted">Alertas</p>
            {day.alerts.length === 0 ? <p className="text-sm text-positive">Todo el día está cubierto.</p> : (
              <ul className="space-y-1 text-sm">
                {day.alerts.map((a) => (
                  <li key={a.from} className="flex gap-2"><span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", BAR[a.level])} /><span><b className="tabular-nums">{a.from}–{a.to}</b> · {a.text}</span></li>
                ))}
              </ul>
            )}
          </div>
          {day.suggestions.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-muted">Quién está libre ese día</p>
              <ul className="space-y-1 text-sm">
                {day.suggestions.map((s) => <li key={s.rule}><b>{s.rule}:</b> {s.names.length ? s.names.join(", ") : <span className="text-muted">nadie de ese puesto está libre; considere un turno de apoyo.</span>}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
