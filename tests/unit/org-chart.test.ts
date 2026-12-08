import { describe, expect, it } from "vitest";
import { initials, shortName, levelColor, LEVEL_COLORS, treeDepth, treeWidth } from "@/lib/org-chart";

describe("organigrama", () => {
  it("nombre corto: primer nombre + inicial del apellido", () => {
    expect(shortName("Mario Alberto", "Rodríguez")).toBe("Mario R.");
    expect(shortName("  Ana ", "pérez")).toBe("Ana P.");
    expect(shortName("Luis", "")).toBe("Luis");
  });
  it("iniciales para el círculo sin foto", () => {
    expect(initials("mario", "rodríguez")).toBe("MR");
    expect(initials("", "")).toBe("?");
  });
  it("color por nivel; niveles profundos usan el último", () => {
    expect(levelColor(0)).toBe(LEVEL_COLORS[0]);
    expect(levelColor(99)).toBe(LEVEL_COLORS[LEVEL_COLORS.length - 1]);
  });
  it("profundidad y ancho del árbol", () => {
    const tree = [{ id: "a", children: [{ id: "b", children: [{ id: "c", children: [] }] }, { id: "d", children: [] }] }];
    expect(treeDepth(tree)).toBe(3);
    expect(treeWidth(tree)).toBe(2);
    expect(treeDepth([])).toBe(0);
  });
});
