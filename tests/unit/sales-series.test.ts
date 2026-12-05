import { describe, expect, it } from "vitest";
import { salesSeries, normalizeSalesRange, bucketStart } from "@/lib/sales-series";

const pts = [
  { date: "2026-03-02", amount: "100.10" }, { date: "2026-03-02", amount: "50.05" }, { date: "2026-03-04", amount: "10" },
  { date: "2026-03-09", amount: "5" }, { date: "2026-04-15", amount: "1000" }, { date: "2027-01-01", amount: "7" },
  { date: "2026-02-28", amount: "999" }, // fuera de rango
];

describe("gráfica de ventas", () => {
  it("por días: incluye días sin ventas en cero y suma exacto", () => {
    const s = salesSeries(pts, "2026-03-01", "2026-03-04", "day");
    expect(s.map((b) => [b.label, b.total])).toEqual([["01/03", "0.00"], ["02/03", "150.15"], ["03/03", "0.00"], ["04/03", "10.00"]]);
  });

  it("por semanas: de lunes a domingo", () => {
    expect(bucketStart(new Date("2026-03-08T00:00:00Z"), "week").toISOString().slice(0, 10)).toBe("2026-03-02"); // domingo → lunes anterior
    const s = salesSeries(pts, "2026-03-01", "2026-03-15", "week");
    expect(s.map((b) => [b.key, b.total])).toEqual([["2026-02-23", "0.00"], ["2026-03-02", "160.15"], ["2026-03-09", "5.00"]]);
  });

  it("por meses y años", () => {
    expect(salesSeries(pts, "2026-03-01", "2026-04-30", "month").map((b) => [b.label, b.total])).toEqual([["Mar 2026", "165.15"], ["Abr 2026", "1000.00"]]);
    expect(salesSeries(pts, "2026-03-01", "2027-12-31", "year").map((b) => [b.label, b.total])).toEqual([["2026", "1165.15"], ["2027", "7.00"]]);
  });

  it("rango: ordena, limita a 2026–2040 y avisa si hay demasiadas barras", () => {
    expect(normalizeSalesRange({ from: "2026-05-10", to: "2026-05-01", group: "day" }, "2026-12-05")).toMatchObject({ from: "2026-05-01", to: "2026-05-10", error: null });
    expect(normalizeSalesRange({}, "2026-12-05")).toMatchObject({ from: "2026-12-01", to: "2026-12-05", group: "day" });
    expect(normalizeSalesRange({ from: "2020-01-01", to: "2050-01-01", group: "year" }, "2026-12-05")).toMatchObject({ from: "2026-01-01", to: "2040-12-31", error: null });
    expect(normalizeSalesRange({ from: "2026-01-01", to: "2028-12-31", group: "day" }, "2026-12-05").error).toMatch(/muy largo/);
    expect(normalizeSalesRange({ from: "basura", group: "x" }, "2026-12-05")).toMatchObject({ from: "2026-12-01", group: "day" });
  });
});
