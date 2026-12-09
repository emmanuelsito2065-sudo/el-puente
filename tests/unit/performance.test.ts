import { describe, expect, it } from "vitest";
import { scaleName, compareEvaluations, weakCriteria } from "@/lib/performance";


describe("Sección 2: escala, autoevaluación y capacitación", () => {
  it("nombre de la escala", () => {
    expect(scaleName("3")).toBe("Cumple");
    expect(scaleName("4.6")).toBe("Supera");
    expect(scaleName("2.68")).toBe("Por mejorar");
    expect(scaleName("5")).toBe("Sobresaliente");
    expect(scaleName(null)).toBeNull();
  });
  it("compara jefe contra autoevaluación y marca diferencias de 2 o más", () => {
    const r = compareEvaluations([{ id: "a", name: "Puntualidad" }, { id: "b", name: "Trato" }, { id: "c", name: "Orden" }], { a: "2", b: "4" }, { a: "5", b: "4", c: "3" });
    expect(r[0]).toMatchObject({ manager: 2, self: 5, diff: -3, talk: true });
    expect(r[1]).toMatchObject({ diff: 0, talk: false });
    expect(r[2]).toMatchObject({ manager: null, self: 3, diff: null, talk: false });
  });
  it("criterios bajos (menos de 3) sugieren capacitación", () => {
    expect(weakCriteria([{ name: "Caja", score: "2" }, { name: "Trato", score: "3" }])).toEqual(["Caja"]);
  });
});
