import { describe, it, expect } from "vitest";
import { incomeStatement, cashFlow, vatSummary, plAmount, budgetVsActual, obligationStatus, variationPct, type PLLine } from "@/lib/finance";

const L = (kind: PLLine["kind"], group: PLLine["group"], base: string, tax = "0", creditable = false): PLLine => ({ kind, group, base, taxAmount: tax, taxCreditable: creditable });

describe("estado de resultados", () => {
  it("excluye el IVA trasladado del ingreso y suma el IVA no acreditable al gasto", () => {
    expect(plAmount(L("INCOME", "REVENUE", "1000", "160")).toFixed(2)).toBe("1000.00");
    expect(plAmount(L("EXPENSE", "OPERATING_EXPENSE", "100", "16", false)).toFixed(2)).toBe("116.00");
    expect(plAmount(L("EXPENSE", "OPERATING_EXPENSE", "100", "16", true)).toFixed(2)).toBe("100.00");
  });

  it("calcula los rubros completos cuando existen los datos", () => {
    const is = incomeStatement([
      L("INCOME", "REVENUE", "10000", "1600"),
      L("INCOME", "SALES_RETURNS", "500"),
      L("EXPENSE", "COST_OF_SALES", "6000", "960", true),
      L("EXPENSE", "OPERATING_EXPENSE", "1500", "240", true),
      L("INCOME", "OTHER_INCOME", "200"),
      L("EXPENSE", "OTHER_EXPENSE", "100"),
      L("EXPENSE", "INCOME_TAX", "300"),
    ]);
    expect(is.netRevenue.toFixed(2)).toBe("9500.00");
    expect(is.grossProfit?.toFixed(2)).toBe("3500.00");
    expect(is.operatingResult.toFixed(2)).toBe("2000.00");
    expect(is.netResult.toFixed(2)).toBe("1800.00");
    expect(is.warnings).toHaveLength(0);
    expect(is.grossMarginPct?.toFixed(2)).toBe("36.84");
  });

  it("no inventa costo de ventas: utilidad bruta no calculable y advertencia", () => {
    const is = incomeStatement([L("INCOME", "REVENUE", "1000"), L("EXPENSE", "OPERATING_EXPENSE", "200")]);
    expect(is.grossProfit).toBeNull();
    expect(is.grossMarginPct).toBeNull();
    expect(is.warnings.join(" ")).toMatch(/costo de ventas/);
    expect(is.warnings.join(" ")).toMatch(/antes de impuestos/);
  });

  it("préstamos, aportaciones, transferencias y pagos de cuentas no afectan resultados", () => {
    const is = incomeStatement([
      L("LOAN_RECEIVED", null, "50000"), L("CAPITAL_CONTRIBUTION", null, "10000"), L("TRANSFER", null, "3000"),
      L("PAYABLE_PAYMENT", null, "2000"), L("ASSET_PURCHASE", null, "8000"), L("INCOME", "REVENUE", "100"),
    ]);
    expect(is.revenue.toFixed(2)).toBe("100.00");
    expect(is.netResult.toFixed(2)).toBe("100.00");
  });

  it("los reversos (importes negativos) se compensan", () => {
    const is = incomeStatement([L("EXPENSE", "OPERATING_EXPENSE", "300"), L("EXPENSE", "OPERATING_EXPENSE", "-300")]);
    expect(is.operatingExpenses.toFixed(2)).toBe("0.00");
  });
});

describe("flujo de efectivo", () => {
  it("separa actividades y no cuenta transferencias como entradas/salidas", () => {
    const cf = cashFlow([
      { kind: "INCOME", total: "1160", affectsCash: true, accountId: "caja", counterAccountId: null },
      { kind: "EXPENSE", total: "116", affectsCash: true, accountId: "banco", counterAccountId: null },
      { kind: "EXPENSE", total: "999", affectsCash: false, accountId: null, counterAccountId: null }, // a crédito
      { kind: "TRANSFER", total: "500", affectsCash: true, accountId: "caja", counterAccountId: "banco" },
      { kind: "LOAN_RECEIVED", total: "10000", affectsCash: true, accountId: "banco", counterAccountId: null },
      { kind: "ASSET_PURCHASE", total: "3000", affectsCash: true, accountId: "banco", counterAccountId: null },
    ]);
    expect(cf.inflows.toFixed(2)).toBe("11160.00");
    expect(cf.outflows.toFixed(2)).toBe("3116.00");
    expect(cf.net.toFixed(2)).toBe("8044.00");
    expect(cf.byClass.FINANCING.in.toFixed(2)).toBe("10000.00");
    expect(cf.byClass.INVESTING.out.toFixed(2)).toBe("3000.00");
    expect(cf.byAccount.get("caja")?.toFixed(2)).toBe("660.00");
    expect(cf.byAccount.get("banco")?.toFixed(2)).toBe("7384.00");
  });
});

describe("IVA estimado", () => {
  it("solo acredita IVA con comprobante", () => {
    const v = vatSummary([
      { ...L("INCOME", "REVENUE", "1000", "160"), hasInvoice: true },
      { ...L("EXPENSE", "OPERATING_EXPENSE", "500", "80", true), hasInvoice: true },
      { ...L("EXPENSE", "OPERATING_EXPENSE", "100", "16", true), hasInvoice: false },
    ]);
    expect(v.transferred.toFixed(2)).toBe("160.00");
    expect(v.creditable.toFixed(2)).toBe("80.00");
    expect(v.nonCreditable.toFixed(2)).toBe("16.00");
    expect(v.estimatedBalance.toFixed(2)).toBe("80.00");
  });
});

describe("cuentas, presupuestos y variaciones", () => {
  it("estado de obligación según pagos", () => {
    expect(obligationStatus("100", "0")).toBe("PENDING");
    expect(obligationStatus("100", "40")).toBe("PARTIAL");
    expect(obligationStatus("100", "100")).toBe("PAID");
    expect(obligationStatus("100", "0", true)).toBe("CANCELLED");
  });
  it("presupuesto vs real con filtro de meses", () => {
    const r = budgetVsActual(
      [{ categoryId: "a", month: 1, amount: "100" }, { categoryId: "a", month: 2, amount: "100" }, { categoryId: "a", month: 3, amount: "100" }],
      [{ categoryId: "a", month: 1, amount: "120" }, { categoryId: "a", month: 2, amount: "60" }, { categoryId: "b", month: 1, amount: "10" }],
      [1, 2],
    );
    const a = r.find((x) => x.categoryId === "a")!;
    expect(a.budget.toFixed(2)).toBe("200.00");
    expect(a.actual.toFixed(2)).toBe("180.00");
    expect(a.variance.toFixed(2)).toBe("-20.00");
    expect(a.executionPct?.toFixed(1)).toBe("90.0");
    expect(r.find((x) => x.categoryId === "b")!.executionPct).toBeNull();
  });
  it("variación porcentual", () => {
    expect(variationPct("150", "100")?.toFixed(1)).toBe("50.0");
    expect(variationPct("50", "0")).toBeNull();
    expect(variationPct("-50", "-100")?.toFixed(1)).toBe("50.0");
  });
});
