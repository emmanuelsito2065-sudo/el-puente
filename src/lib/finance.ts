/**
 * Reglas financieras puras (sin acceso a BD). Ver docs/FINANCIAL_RULES.md.
 *
 * Principios:
 *  - Solo INCOME y EXPENSE afectan el estado de resultados. Préstamos, aportaciones, retiros,
 *    transferencias, compras de activo, anticipos y pagos/cobros de cuentas NO son ingresos ni gastos.
 *  - Para gastos, el IVA no acreditable forma parte del gasto; el IVA acreditable no.
 *  - Para ingresos, el IVA trasladado no es ingreso.
 *  - Los reversos se guardan con importes negativos y se compensan al sumar.
 *  - El flujo de efectivo solo considera movimientos con affectsCash = true.
 */
import { dec, D, sum, type Dec, type DecimalLike } from "@/lib/money";

export type Kind =
  | "INCOME" | "EXPENSE" | "TRANSFER" | "LOAN_RECEIVED" | "LOAN_REPAYMENT" | "CAPITAL_CONTRIBUTION" | "OWNER_WITHDRAWAL"
  | "ASSET_PURCHASE" | "ADVANCE_RECEIVED" | "ADVANCE_PAID" | "PAYABLE_PAYMENT" | "RECEIVABLE_COLLECTION";

export type Group = "REVENUE" | "SALES_RETURNS" | "COST_OF_SALES" | "OPERATING_EXPENSE" | "OTHER_INCOME" | "OTHER_EXPENSE" | "INCOME_TAX";

/** Signo del movimiento sobre la cuenta principal (+ entrada, − salida). */
export const CASH_SIGN: Record<Kind, 1 | -1> = {
  INCOME: 1, EXPENSE: -1, TRANSFER: -1, LOAN_RECEIVED: 1, LOAN_REPAYMENT: -1, CAPITAL_CONTRIBUTION: 1, OWNER_WITHDRAWAL: -1,
  ASSET_PURCHASE: -1, ADVANCE_RECEIVED: 1, ADVANCE_PAID: -1, PAYABLE_PAYMENT: -1, RECEIVABLE_COLLECTION: 1,
};

export const PL_KINDS: Kind[] = ["INCOME", "EXPENSE"];

export const CASH_FLOW_CLASS: Record<Kind, "OPERATING" | "INVESTING" | "FINANCING" | "INTERNAL"> = {
  INCOME: "OPERATING", EXPENSE: "OPERATING", PAYABLE_PAYMENT: "OPERATING", RECEIVABLE_COLLECTION: "OPERATING", ADVANCE_RECEIVED: "OPERATING", ADVANCE_PAID: "OPERATING",
  ASSET_PURCHASE: "INVESTING", LOAN_RECEIVED: "FINANCING", LOAN_REPAYMENT: "FINANCING", CAPITAL_CONTRIBUTION: "FINANCING", OWNER_WITHDRAWAL: "FINANCING", TRANSFER: "INTERNAL",
};

export interface PLLine {
  kind: Kind;
  group: Group | null;
  base: DecimalLike;
  taxAmount: DecimalLike;
  taxCreditable: boolean;
}

/** Importe que afecta resultados de una partida (0 si no es INCOME/EXPENSE). */
export function plAmount(l: PLLine): Dec {
  if (l.kind === "INCOME") return dec(l.base);
  if (l.kind === "EXPENSE") return dec(l.base).plus(l.taxCreditable ? 0 : dec(l.taxAmount));
  return new D(0);
}

export interface IncomeStatement {
  revenue: Dec;
  returns: Dec;
  netRevenue: Dec;
  costOfSales: Dec;
  grossProfit: Dec | null; // null => no hay costo de ventas registrado: no se calcula margen bruto
  operatingExpenses: Dec;
  operatingResult: Dec;
  otherIncome: Dec;
  otherExpenses: Dec;
  incomeTax: Dec;
  netResult: Dec;
  hasCostOfSales: boolean;
  hasIncomeTax: boolean;
  grossMarginPct: Dec | null;
  operatingMarginPct: Dec | null;
  warnings: string[];
}

export function incomeStatement(lines: PLLine[]): IncomeStatement {
  const by = (g: Group) => sum(lines.filter((l) => l.group === g && PL_KINDS.includes(l.kind)).map(plAmount));
  const revenue = by("REVENUE");
  const returns = by("SALES_RETURNS");
  const netRevenue = revenue.minus(returns);
  const costOfSales = by("COST_OF_SALES");
  const hasCostOfSales = lines.some((l) => l.group === "COST_OF_SALES" && PL_KINDS.includes(l.kind));
  const operatingExpenses = by("OPERATING_EXPENSE");
  const otherIncome = by("OTHER_INCOME");
  const otherExpenses = by("OTHER_EXPENSE");
  const incomeTax = by("INCOME_TAX");
  const hasIncomeTax = lines.some((l) => l.group === "INCOME_TAX" && PL_KINDS.includes(l.kind));
  const grossProfit = hasCostOfSales ? netRevenue.minus(costOfSales) : null;
  const operatingResult = netRevenue.minus(costOfSales).minus(operatingExpenses);
  const netResult = operatingResult.plus(otherIncome).minus(otherExpenses).minus(incomeTax);
  const uncategorized = lines.filter((l) => PL_KINDS.includes(l.kind) && !l.group).length;
  const warnings: string[] = [];
  if (!hasCostOfSales) warnings.push("No hay costo de ventas registrado: no se calcula la utilidad bruta ni el margen bruto, y el resultado operativo no refleja el costo de la mercancía.");
  if (!hasIncomeTax) warnings.push("No hay impuestos sobre la utilidad registrados: el resultado neto es antes de impuestos.");
  if (uncategorized) warnings.push(`${uncategorized} partida(s) sin categoría no se incluyen en el estado de resultados.`);
  return {
    revenue, returns, netRevenue, costOfSales, grossProfit, operatingExpenses, operatingResult, otherIncome, otherExpenses, incomeTax, netResult,
    hasCostOfSales, hasIncomeTax, warnings,
    grossMarginPct: grossProfit && !netRevenue.isZero() ? grossProfit.div(netRevenue).times(100).toDecimalPlaces(2) : null,
    operatingMarginPct: !netRevenue.isZero() ? operatingResult.div(netRevenue).times(100).toDecimalPlaces(2) : null,
  };
}

export interface CashRow {
  kind: Kind;
  total: DecimalLike;
  affectsCash: boolean;
  accountId: string | null;
  counterAccountId: string | null;
}

/** Flujo de efectivo: entradas, salidas y neto por clasificación y por cuenta. */
export function cashFlow(rows: CashRow[]) {
  const byClass = { OPERATING: { in: new D(0), out: new D(0) }, INVESTING: { in: new D(0), out: new D(0) }, FINANCING: { in: new D(0), out: new D(0) } };
  const byAccount = new Map<string, Dec>();
  const add = (acc: string | null, v: Dec) => { if (acc) byAccount.set(acc, (byAccount.get(acc) ?? new D(0)).plus(v)); };
  for (const r of rows.filter((x) => x.affectsCash)) {
    const amt = dec(r.total).times(CASH_SIGN[r.kind]);
    if (r.kind === "TRANSFER") {
      add(r.accountId, amt);
      add(r.counterAccountId, amt.neg());
      continue;
    }
    add(r.accountId, amt);
    const c = byClass[CASH_FLOW_CLASS[r.kind] as keyof typeof byClass];
    if (amt.isPositive()) c.in = c.in.plus(amt);
    else c.out = c.out.plus(amt.abs());
  }
  const inflows = byClass.OPERATING.in.plus(byClass.INVESTING.in).plus(byClass.FINANCING.in);
  const outflows = byClass.OPERATING.out.plus(byClass.INVESTING.out).plus(byClass.FINANCING.out);
  return { byClass, byAccount, inflows, outflows, net: inflows.minus(outflows) };
}

/** Resumen estimado de IVA (no es una declaración fiscal). */
export function vatSummary(lines: (PLLine & { hasInvoice: boolean })[]) {
  const transferred = sum(lines.filter((l) => l.kind === "INCOME").map((l) => l.taxAmount));
  const creditable = sum(lines.filter((l) => l.kind === "EXPENSE" && l.taxCreditable && l.hasInvoice).map((l) => l.taxAmount));
  const nonCreditable = sum(lines.filter((l) => l.kind === "EXPENSE" && !(l.taxCreditable && l.hasInvoice)).map((l) => l.taxAmount));
  return { transferred, creditable, nonCreditable, estimatedBalance: transferred.minus(creditable) };
}

export function obligationStatus(total: DecimalLike, paid: DecimalLike, cancelled = false): "PENDING" | "PARTIAL" | "PAID" | "CANCELLED" {
  if (cancelled) return "CANCELLED";
  const t = dec(total);
  const p = dec(paid);
  if (p.gte(t)) return "PAID";
  if (p.gt(0)) return "PARTIAL";
  return "PENDING";
}

export interface BudgetRow { categoryId: string; month: number; amount: DecimalLike }
export interface ActualRow { categoryId: string; month: number; amount: DecimalLike }

/** Presupuesto vs. real por categoría (variación = real − presupuesto; % cumplimiento). */
export function budgetVsActual(budget: BudgetRow[], actual: ActualRow[], months?: number[]) {
  const inRange = (m: number) => !months || months.includes(m);
  const cats = new Set([...budget.map((b) => b.categoryId), ...actual.map((a) => a.categoryId)]);
  return [...cats].map((categoryId) => {
    const b = sum(budget.filter((x) => x.categoryId === categoryId && inRange(x.month)).map((x) => x.amount));
    const a = sum(actual.filter((x) => x.categoryId === categoryId && inRange(x.month)).map((x) => x.amount));
    return { categoryId, budget: b, actual: a, variance: a.minus(b), executionPct: b.isZero() ? null : a.div(b).times(100).toDecimalPlaces(1) };
  });
}

/** Variación porcentual entre periodos (null si el periodo base es 0). */
export function variationPct(current: DecimalLike, previous: DecimalLike): Dec | null {
  const p = dec(previous);
  if (p.isZero()) return null;
  return dec(current).minus(p).div(p.abs()).times(100).toDecimalPlaces(1);
}
