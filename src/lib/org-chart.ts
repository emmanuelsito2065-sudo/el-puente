/** Reglas puras del organigrama (probadas en tests/unit/org-chart.test.ts). */

/** Iniciales para el círculo cuando no hay foto: «Mario Rodríguez» → «MR». */
export function initials(firstName: string, lastName: string) {
  const a = firstName.trim().charAt(0);
  const b = lastName.trim().charAt(0);
  return `${a}${b}`.toUpperCase() || "?";
}

/** Nombre corto del cuadro: primer nombre + inicial del primer apellido («Mario R.»). */
export function shortName(firstName: string, lastName: string) {
  const first = firstName.trim().split(/\s+/)[0] ?? "";
  const last = lastName.trim().charAt(0).toUpperCase();
  return last ? `${first} ${last}.` : first;
}

/** Colores por nivel (paleta El Puente: rojo, negro/gris oscuro, rojo suave, gris). */
export const LEVEL_COLORS = ["#C62828", "#1F2937", "#E57373", "#6B7280", "#9CA3AF"] as const;
export function levelColor(depth: number) {
  return LEVEL_COLORS[Math.min(depth, LEVEL_COLORS.length - 1)]!;
}

export interface ChartNode {
  id: string;
  children: ChartNode[];
}

/** Profundidad máxima del árbol (para decidir el tamaño del PDF). */
export function treeDepth(nodes: ChartNode[]): number {
  return nodes.length === 0 ? 0 : 1 + Math.max(...nodes.map((n) => treeDepth(n.children)));
}

/** Cantidad de «hojas» (ancho del árbol). */
export function treeWidth(nodes: ChartNode[]): number {
  return nodes.reduce((t, n) => t + (n.children.length ? treeWidth(n.children) : 1), 0);
}
