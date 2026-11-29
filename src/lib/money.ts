/**
 * Aritmética monetaria exacta. NUNCA usar number/float para importes críticos.
 * Regla de redondeo: ROUND_HALF_UP a 2 decimales por partida (ver docs/FINANCIAL_RULES.md).
 */
import Decimal from "decimal.js";

export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;
export type DecimalLike = Dec | string | number | { toString(): string };

export function dec(v: DecimalLike | null | undefined): Dec {
  if (v === null || v === undefined || v === "") return new D(0);
  return new D(typeof v === "object" ? v.toString() : v);
}

export function round2(v: DecimalLike): Dec {
  return dec(v).toDecimalPlaces(2, D.ROUND_HALF_UP);
}

export function sum(values: DecimalLike[]): Dec {
  return values.reduce<Dec>((acc, v) => acc.plus(dec(v)), new D(0));
}

/** Convierte a string con 2 decimales para persistir en columnas Decimal(14,2). */
export function toMoneyString(v: DecimalLike): string {
  return round2(v).toFixed(2);
}

/** Formato oficial del sistema: $1,000.00 MXN (sin pasar por float). */
export function formatMXN(v: DecimalLike | null | undefined, opts: { suffix?: boolean } = {}): string {
  const d = round2(dec(v));
  const neg = d.isNegative();
  const [intPart, frac] = d.abs().toFixed(2).split(".");
  const grouped = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${grouped}.${frac}${opts.suffix === false ? "" : " MXN"}`;
}

export function pct(part: DecimalLike, whole: DecimalLike): Dec | null {
  const w = dec(whole);
  if (w.isZero()) return null;
  return dec(part).div(w).times(100).toDecimalPlaces(2);
}

export function formatPct(v: DecimalLike | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return `${dec(v).toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// IVA
// ---------------------------------------------------------------------------

export type TaxTreatment = "TAXED" | "ZERO_RATE" | "EXEMPT" | "NOT_SUBJECT";

export interface TaxLineInput {
  amount: DecimalLike; // importe capturado
  taxIncluded: boolean; // true: el importe ya incluye IVA
  treatment: TaxTreatment;
  rate: DecimalLike; // 0.16, 0.08 ... (solo aplica si TAXED)
}

export interface TaxLineResult {
  base: Dec;
  taxAmount: Dec;
  total: Dec;
  effectiveRate: Dec;
}

/**
 * Calcula base, IVA y total de una partida.
 * - Solo el tratamiento TAXED genera impuesto. Tasa 0%, exento y no objeto => IVA = 0.
 * - No se suma IVA automáticamente: depende de `taxIncluded` y del tratamiento elegido.
 * - Es un cálculo administrativo estimado; no constituye determinación fiscal.
 */
export function computeTaxLine(input: TaxLineInput): TaxLineResult {
  const amount = round2(input.amount);
  const rate = input.treatment === "TAXED" ? dec(input.rate) : new D(0);
  if (rate.isNegative() || rate.gte(1)) throw new Error("Tasa de impuesto fuera de rango");
  if (rate.isZero()) {
    return { base: amount, taxAmount: new D(0), total: amount, effectiveRate: rate };
  }
  if (input.taxIncluded) {
    const base = round2(amount.div(rate.plus(1)));
    return { base, taxAmount: amount.minus(base), total: amount, effectiveRate: rate };
  }
  const tax = round2(amount.times(rate));
  return { base: amount, taxAmount: tax, total: amount.plus(tax), effectiveRate: rate };
}

export function totalsOf(lines: Pick<TaxLineResult, "base" | "taxAmount" | "total">[]) {
  return {
    subtotal: sum(lines.map((l) => l.base)),
    taxAmount: sum(lines.map((l) => l.taxAmount)),
    total: sum(lines.map((l) => l.total)),
  };
}
