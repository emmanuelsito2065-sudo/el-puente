/**
 * Color principal de los documentos PDF a partir del logo.
 * Se toma el tono saturado más frecuente del logo y se oscurece lo necesario para que:
 *   - el texto blanco sobre ese color sea legible, y
 *   - al imprimir en blanco y negro se vea como un gris oscuro (nunca desaparece).
 * Si el logo no tiene un color claro (blanco y negro, transparente) se usa el color institucional.
 */

export const DEFAULT_PDF_COLOR = "#7F1919";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function rgbToHsl({ r, g, b }: Rgb): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) return { r: l * 255, g: l * 255, b: l * 255 };
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: hue(p, q, h + 1 / 3) * 255, g: hue(p, q, h) * 255, b: hue(p, q, h - 1 / 3) * 255 };
}

/** Luminancia relativa (WCAG). */
export function luminance({ r, g, b }: Rgb): number {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** Contraste entre blanco y el color. */
export function contrastWithWhite(c: Rgb): number {
  return 1.05 / (luminance(c) + 0.05);
}

/**
 * Elige el color a partir de los píxeles RGBA del logo (muestreados).
 * `pixels` es un arreglo plano [r,g,b,a, r,g,b,a, ...].
 */
export function brandColorFromPixels(pixels: ArrayLike<number>, step = 1): string {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const stride = 4 * Math.max(1, Math.floor(step));
  for (let i = 0; i + 3 < pixels.length; i += stride) {
    const a = pixels[i + 3]!;
    if (a < 128) continue;
    const c = { r: pixels[i]!, g: pixels[i + 1]!, b: pixels[i + 2]! };
    const [h, s, l] = rgbToHsl(c);
    // Ignora blancos, negros y grises: no definen el color de la marca.
    if (s < 0.35 || l < 0.12 || l > 0.9) continue;
    const key = Math.floor(h * 24) % 24;
    const bk = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bk.n++;
    bk.r += c.r;
    bk.g += c.g;
    bk.b += c.b;
    buckets.set(key, bk);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
  if (!best || best.n < 5) return DEFAULT_PDF_COLOR;
  return printableColor({ r: best.r / best.n, g: best.g / best.n, b: best.b / best.n });
}

/** Oscurece el color hasta que el blanco tenga contraste ≥ 7 (se imprime como gris oscuro). */
export function printableColor(c: Rgb): string {
  const [h, s0, l0] = rgbToHsl(c);
  const s = Math.min(1, Math.max(0.45, s0));
  let l = Math.min(l0, 0.45);
  let out = hslToRgb(h, s, l);
  while (contrastWithWhite(out) < 7 && l > 0.05) {
    l -= 0.02;
    out = hslToRgb(h, s, l);
  }
  return toHex(out);
}

/** Versión muy clara del color para fondos de encabezados de tabla (se imprime casi blanca). */
export function tintColor(hex: string, amount = 0.9): string {
  const n = parseInt(hex.slice(1), 16);
  const c = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  return toHex({ r: c.r + (255 - c.r) * amount, g: c.g + (255 - c.g) * amount, b: c.b + (255 - c.b) * amount });
}
