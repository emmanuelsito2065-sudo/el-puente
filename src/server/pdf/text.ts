/**
 * Los PDF usan la fuente Helvetica (incluida en todo lector de PDF), que admite el español completo
 * (acentos, ñ, ¿, ¡) pero no símbolos especiales ni emojis. Este filtro reemplaza o quita lo que no se puede imprimir.
 */
const MAP: Record<string, string> = {
  "≥": ">=", "≤": "<=", "→": "->", "←": "<-", "✓": "Sí", "✔": "Sí", "✗": "No", "✘": "No", "×": "x",
  " ": " ", " ": " ", "​": "", "−": "-", "‐": "-", "‑": "-",
};
// Caracteres de la codificación WinAnsi (Helvetica estándar) fuera de Latin-1.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function pdfSafe(s: string): string {
  let out = "";
  for (const ch of s) {
    if (MAP[ch] !== undefined) { out += MAP[ch]; continue; }
    const c = ch.codePointAt(0)!;
    if (c === 10 || c === 9 || (c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WIN_ANSI_EXTRA.has(ch)) out += ch;
  }
  return out;
}

/** Aplica pdfSafe a todas las cadenas de un objeto de datos (fechas y números se conservan). */
export function deepPdfSafe<T>(v: T): T {
  if (typeof v === "string") return pdfSafe(v) as T;
  if (Array.isArray(v)) return v.map(deepPdfSafe) as T;
  if (v && typeof v === "object" && !(v instanceof Date) && !Buffer.isBuffer(v)) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepPdfSafe(x)])) as T;
  }
  return v;
}
