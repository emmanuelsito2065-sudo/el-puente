"use client";
/**
 * Gráficas (Recharts). Paletas validadas con el validador de daltonismo:
 *  - Ingresos/egresos: #15803D / #DC2626 (CVD ΔE 8.6, contraste ≥ 3:1).
 *  - Categórica (sucursales): orden fijo, nunca cíclico.
 * Marcas delgadas, extremos redondeados, un solo eje, leyenda con ≥ 2 series y tooltip.
 */
import * as React from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, ReferenceLine } from "recharts";

export const CATEGORICAL = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const INCOME = "#15803D";
export const EXPENSE = "#DC2626";

const mxn = (v: number) => `$${v.toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const mxnFull = (v: number) => `$${v.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;

export interface SeriesDef { key: string; label: string; color: string }

function TooltipBox({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-border bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: p.color }} />
          <span className="text-muted">{p.name}:</span> {money ? mxnFull(Number(p.value)) : Number(p.value).toLocaleString("es-MX")}
        </p>
      ))}
    </div>
  );
}

/** Barras agrupadas (p. ej. ingresos vs. gastos por mes o por sucursal). */
export function GroupedBars({ data, xKey, series, money = true, height = 280, xInterval = 0 }: { data: Record<string, string | number>[]; xKey: string; series: SeriesDef[]; money?: boolean; height?: number; xInterval?: number | "preserveStartEnd" }) {
  return (
    <div style={{ height }} role="img" aria-label={`Gráfica de barras: ${series.map((s) => s.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid vertical={false} stroke="#EEF0F3" />
          <XAxis dataKey={xKey} tickLine={false} axisLine={{ stroke: "#E5E7EB" }} tick={{ fontSize: 11, fill: "#6B7280" }} interval={xInterval} minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6B7280" }} tickFormatter={money ? mxn : undefined} width={money ? 72 : 36} />
          <Tooltip content={<TooltipBox money={money} />} cursor={{ fill: "rgba(23,23,23,0.04)" }} />
          {series.length > 1 && <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: "#171717" }} />}
          <ReferenceLine y={0} stroke="#D1D5DB" />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Líneas de tendencia (2px, marcadores visibles al pasar el cursor). */
export function TrendLines({ data, xKey, series, money = true, height = 280 }: { data: Record<string, string | number>[]; xKey: string; series: SeriesDef[]; money?: boolean; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`Gráfica de líneas: ${series.map((s) => s.label).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid vertical={false} stroke="#EEF0F3" />
          <XAxis dataKey={xKey} tickLine={false} axisLine={{ stroke: "#E5E7EB" }} tick={{ fontSize: 11, fill: "#6B7280" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6B7280" }} tickFormatter={money ? mxn : undefined} width={money ? 72 : 36} />
          <Tooltip content={<TooltipBox money={money} />} cursor={{ stroke: "#9CA3AF", strokeDasharray: "3 3" }} />
          {series.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "#171717" }} />}
          <ReferenceLine y={0} stroke="#D1D5DB" />
          {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barras horizontales de una sola serie (distribución), con etiqueta de valor. */
export function HorizontalBars({ data, color = "#257de0", money = true }: { data: { label: string; value: number }[]; color?: string; money?: boolean }) {
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  return (
    <ul className="space-y-2" aria-label="Distribución">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm">
          <span className="truncate text-ink" title={d.label}>{d.label}</span>
          <span className="tabular-nums text-ink">{money ? mxnFull(d.value) : d.value.toLocaleString("es-MX")}</span>
          <div className="col-span-2 h-2 rounded bg-canvas" title={`${d.label}: ${money ? mxnFull(d.value) : d.value}`}>
            <div className="h-2 rounded" style={{ width: `${(Math.abs(d.value) / max) * 100}%`, backgroundColor: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
