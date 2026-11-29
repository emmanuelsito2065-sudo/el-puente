import { describe, it, expect } from "vitest";
import { computeTaxLine, formatMXN, round2, sum, totalsOf, pct } from "@/lib/money";

describe("precisión monetaria", () => {
  it("no tiene errores de punto flotante (0.1 + 0.2)", () => {
    expect(sum(["0.10", "0.20"]).toFixed(2)).toBe("0.30");
    expect(sum(Array.from({ length: 1000 }, () => "0.01")).toFixed(2)).toBe("10.00");
  });
  it("redondea ROUND_HALF_UP a 2 decimales", () => {
    expect(round2("2.345").toFixed(2)).toBe("2.35");
    expect(round2("2.344").toFixed(2)).toBe("2.34");
    expect(round2("-2.345").toFixed(2)).toBe("-2.35");
  });
  it("formatea en el estilo del sistema", () => {
    expect(formatMXN("1000")).toBe("$1,000.00 MXN");
    expect(formatMXN("1234567.891")).toBe("$1,234,567.89 MXN");
    expect(formatMXN("-50.5")).toBe("-$50.50 MXN");
    expect(formatMXN("0", { suffix: false })).toBe("$0.00");
    expect(formatMXN(null)).toBe("$0.00 MXN");
  });
  it("porcentaje devuelve null con base cero", () => {
    expect(pct(5, 0)).toBeNull();
    expect(pct(25, 200)?.toFixed(2)).toBe("12.50");
  });
});

describe("cálculo de IVA", () => {
  it("IVA 16% con importe que incluye IVA", () => {
    const r = computeTaxLine({ amount: "1160.00", taxIncluded: true, treatment: "TAXED", rate: "0.16" });
    expect(r.base.toFixed(2)).toBe("1000.00");
    expect(r.taxAmount.toFixed(2)).toBe("160.00");
    expect(r.total.toFixed(2)).toBe("1160.00");
  });
  it("IVA 16% con importe antes de IVA", () => {
    const r = computeTaxLine({ amount: "1000", taxIncluded: false, treatment: "TAXED", rate: "0.16" });
    expect(r.taxAmount.toFixed(2)).toBe("160.00");
    expect(r.total.toFixed(2)).toBe("1160.00");
  });
  it("IVA 8% (región fronteriza)", () => {
    const r = computeTaxLine({ amount: "108", taxIncluded: true, treatment: "TAXED", rate: "0.08" });
    expect(r.base.toFixed(2)).toBe("100.00");
    expect(r.taxAmount.toFixed(2)).toBe("8.00");
  });
  it("base + IVA siempre cuadra con el total aun con redondeo", () => {
    for (const amt of ["0.01", "1.00", "99.99", "100.01", "333.33", "12345.67"]) {
      const r = computeTaxLine({ amount: amt, taxIncluded: true, treatment: "TAXED", rate: "0.16" });
      expect(r.base.plus(r.taxAmount).toFixed(2)).toBe(r.total.toFixed(2));
      expect(r.total.toFixed(2)).toBe(Number(amt).toFixed(2));
    }
  });
  it("tasa 0%, exento y no objeto no generan IVA aunque se indique una tasa", () => {
    for (const t of ["ZERO_RATE", "EXEMPT", "NOT_SUBJECT"] as const) {
      const r = computeTaxLine({ amount: "500", taxIncluded: false, treatment: t, rate: "0.16" });
      expect(r.taxAmount.toFixed(2)).toBe("0.00");
      expect(r.total.toFixed(2)).toBe("500.00");
    }
  });
  it("rechaza tasas fuera de rango", () => {
    expect(() => computeTaxLine({ amount: "1", taxIncluded: true, treatment: "TAXED", rate: "1.5" })).toThrow();
    expect(() => computeTaxLine({ amount: "1", taxIncluded: true, treatment: "TAXED", rate: "-0.1" })).toThrow();
  });
  it("totaliza partidas con tasas distintas", () => {
    const lines = [
      computeTaxLine({ amount: "116", taxIncluded: true, treatment: "TAXED", rate: "0.16" }),
      computeTaxLine({ amount: "50", taxIncluded: true, treatment: "ZERO_RATE", rate: "0" }),
      computeTaxLine({ amount: "100", taxIncluded: false, treatment: "TAXED", rate: "0.08" }),
    ];
    const t = totalsOf(lines);
    expect(t.subtotal.toFixed(2)).toBe("250.00");
    expect(t.taxAmount.toFixed(2)).toBe("24.00");
    expect(t.total.toFixed(2)).toBe("274.00");
  });
});
