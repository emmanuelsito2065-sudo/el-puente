import { describe, expect, it } from "vitest";
import { brandColorFromPixels, contrastWithWhite, DEFAULT_PDF_COLOR, printableColor, tintColor } from "@/lib/pdf-color";

function solid(r: number, g: number, b: number, n = 100, a = 255) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(r, g, b, a);
  return out;
}
const hexToRgb = (h: string) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });

describe("color de los PDF a partir del logo", () => {
  it("toma el tono dominante del logo y lo deja legible con texto blanco (contraste ≥ 7)", () => {
    const px = [...solid(255, 255, 255, 400), ...solid(30, 120, 220, 300), ...solid(250, 200, 20, 50)];
    const c = brandColorFromPixels(px);
    const rgb = hexToRgb(c);
    expect(rgb.b).toBeGreaterThan(rgb.r); // azul dominante
    expect(contrastWithWhite(rgb)).toBeGreaterThanOrEqual(7);
  });

  it("ignora transparencias, blancos, negros y grises; sin color usa el institucional", () => {
    expect(brandColorFromPixels([...solid(0, 0, 0, 200), ...solid(255, 255, 255, 200), ...solid(128, 128, 128, 200)])).toBe(DEFAULT_PDF_COLOR);
    expect(brandColorFromPixels(solid(30, 120, 220, 200, 0))).toBe(DEFAULT_PDF_COLOR);
    expect(brandColorFromPixels([])).toBe(DEFAULT_PDF_COLOR);
  });

  it("un color claro (amarillo) se oscurece hasta ser imprimible", () => {
    const c = printableColor({ r: 255, g: 230, b: 0 });
    expect(contrastWithWhite(hexToRgb(c))).toBeGreaterThanOrEqual(7);
  });

  it("el tinte para fondos es casi blanco", () => {
    const t = hexToRgb(tintColor("#7F1919", 0.9));
    expect(Math.min(t.r, t.g, t.b)).toBeGreaterThan(220);
  });
});
