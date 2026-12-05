/**
 * Serie de ventas para la gráfica del panel: agrupa importes por día, semana (lunes a domingo),
 * mes o año, incluyendo los periodos sin ventas (en cero) para no deformar la gráfica.
 * Función pura con Decimal; las fechas son "AAAA-MM-DD" (fecha contable, sin hora).
 */
import { sum, type DecimalLike } from "./money";
import { MONTHS_SHORT_ES, SYSTEM_YEAR_MIN, SYSTEM_YEAR_MAX } from "./dates";

export type SalesGroup = "day" | "week" | "month" | "year";
export const SALES_GROUPS: { value: SalesGroup; label: string }[] = [
  { value: "day", label: "Días" }, { value: "week", label: "Semanas" }, { value: "month", label: "Meses" }, { value: "year", label: "Años" },
];
/** Máximo de barras: evita gráficas ilegibles (p. ej. 5 años por día). */
export const MAX_BUCKETS = 400;
export const SALES_MIN_DATE = `${SYSTEM_YEAR_MIN}-01-01`;
export const SALES_MAX_DATE = `${SYSTEM_YEAR_MAX}-12-31`;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const toStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const dm = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** Inicio del periodo que contiene la fecha. */
export function bucketStart(d: Date, g: SalesGroup): Date {
  if (g === "day") return d;
  if (g === "week") return addDays(d, -((d.getUTCDay() + 6) % 7)); // lunes
  if (g === "month") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function nextBucket(d: Date, g: SalesGroup): Date {
  if (g === "day") return addDays(d, 1);
  if (g === "week") return addDays(d, 7);
  if (g === "month") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return new Date(Date.UTC(d.getUTCFullYear() + 1, 0, 1));
}

function bucketLabel(d: Date, g: SalesGroup, multiYear: boolean): string {
  if (g === "day") return multiYear ? `${dm(d)}/${String(d.getUTCFullYear()).slice(2)}` : dm(d);
  if (g === "week") return `Sem. ${dm(d)}${multiYear ? `/${String(d.getUTCFullYear()).slice(2)}` : ""}`;
  if (g === "month") return `${MONTHS_SHORT_ES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return String(d.getUTCFullYear());
}

export interface SalesRange { from: string; to: string; group: SalesGroup; error: string | null }

/** Normaliza el rango pedido (orden, límites 2026–2040, agrupación válida y número de barras). */
export function normalizeSalesRange(input: { from?: string; to?: string; group?: string }, today: string): SalesRange {
  const group = (SALES_GROUPS.some((g) => g.value === input.group) ? input.group : "day") as SalesGroup;
  const clamp = (s: string) => (s < SALES_MIN_DATE ? SALES_MIN_DATE : s > SALES_MAX_DATE ? SALES_MAX_DATE : s);
  const t = clamp(today);
  let from = input.from && ISO.test(input.from) && !Number.isNaN(toDate(input.from).getTime()) ? clamp(input.from) : `${t.slice(0, 8)}01`;
  let to = input.to && ISO.test(input.to) && !Number.isNaN(toDate(input.to).getTime()) ? clamp(input.to) : t;
  if (from > to) [from, to] = [to, from];
  const n = countBuckets(from, to, group);
  const error = n > MAX_BUCKETS ? `El periodo es muy largo para verlo por ${SALES_GROUPS.find((g) => g.value === group)!.label.toLowerCase()} (${n} barras). Elija una agrupación mayor o un rango más corto.` : null;
  return { from, to, group, error };
}

export function countBuckets(from: string, to: string, g: SalesGroup): number {
  let n = 0;
  const end = toDate(to);
  for (let d = bucketStart(toDate(from), g); d <= end && n <= MAX_BUCKETS; d = nextBucket(d, g)) n++;
  return n;
}

export interface SalesPoint { date: string; amount: DecimalLike }
export interface SalesBucket { key: string; label: string; total: string }

/** Suma las ventas por periodo. Solo cuenta fechas dentro del rango [from, to] (ambos incluidos). */
export function salesSeries(points: SalesPoint[], from: string, to: string, g: SalesGroup): SalesBucket[] {
  const end = toDate(to);
  const multiYear = from.slice(0, 4) !== to.slice(0, 4);
  const groups = new Map<string, DecimalLike[]>();
  for (const p of points) {
    if (p.date < from || p.date > to) continue;
    const k = toStr(bucketStart(toDate(p.date), g));
    const list = groups.get(k);
    if (list) list.push(p.amount); else groups.set(k, [p.amount]);
  }
  const out: SalesBucket[] = [];
  for (let d = bucketStart(toDate(from), g); d <= end && out.length < MAX_BUCKETS; d = nextBucket(d, g)) {
    const k = toStr(d);
    out.push({ key: k, label: bucketLabel(d, g, multiYear), total: sum(groups.get(k) ?? []).toFixed(2) });
  }
  return out;
}
