/**
 * Cobertura de personal por tramos de 30 minutos (probado en tests/unit/coverage.test.ts).
 *  - Total de la tienda: nunca menos de `minStaff` (por defecto 1) mientras está abierta.
 *  - Reglas por grupo de puestos (p. ej. Cajeras 2 en la mañana y 2 en la tarde; Reparto y carga 2 y 2).
 *  - Verde: todo cubierto. Amarillo: algún grupo con menos del mínimo pero con al menos 1. Rojo: tienda por
 *    debajo del mínimo o un grupo sin nadie.
 */

export interface CoverageRuleInput { id: string; name: string; positionIds: string[]; minMorning: number; minAfternoon: number }
export interface BranchHours { openTime: string | null; closeTime: string | null; middayTime: string | null; minStaff: number }
/** Bloque trabajado en minutos locales del día (0-1440; un turno que pasa la medianoche se corta a 1440). */
export interface WorkBlock { employeeId: string; positionId: string | null; start: number; end: number }

export type Level = "ok" | "warn" | "bad";
export interface SlotCoverage {
  start: number; // minutos
  label: string; // «06:30»
  total: number;
  level: Level;
  rules: { id: string; name: string; have: number; need: number }[];
  missing: string[]; // textos «Cajeras: 1 de 2»
}

export const DEFAULT_OPEN = "06:30";
export const DEFAULT_CLOSE = "19:00";
export const DEFAULT_MIDDAY = "12:00";

export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
}
export function toHHMM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Tramos de 30 min entre apertura y cierre. */
export function slotStarts(h: BranchHours): number[] {
  const open = toMin(h.openTime || DEFAULT_OPEN);
  let close = toMin(h.closeTime || DEFAULT_CLOSE);
  if (close <= open) close += 1440;
  const out: number[] = [];
  for (let t = open; t < Math.min(close, open + 1440); t += 30) out.push(t);
  return out;
}

/** Cobertura de un día. Un bloque cubre un tramo si lo cubre completo o en parte (al menos 15 min). */
export function dayCoverage(h: BranchHours, rules: CoverageRuleInput[], blocks: WorkBlock[]): SlotCoverage[] {
  const midday = toMin(h.middayTime || DEFAULT_MIDDAY);
  const minStaff = Math.max(1, h.minStaff || 1);
  return slotStarts(h).map((s) => {
    const e = s + 30;
    const present = new Map<string, string | null>();
    for (const b of blocks) {
      const overlap = Math.min(b.end, e) - Math.max(b.start, s);
      if (overlap >= 15) present.set(b.employeeId, b.positionId);
    }
    const positions = [...present.values()];
    const morning = s < midday;
    const rs = rules.map((r) => ({ id: r.id, name: r.name, have: positions.filter((p) => p && r.positionIds.includes(p)).length, need: morning ? r.minMorning : r.minAfternoon }));
    const missing = [
      ...(present.size < minStaff ? [`Tienda: ${present.size} de ${minStaff}`] : []),
      ...rs.filter((r) => r.have < r.need).map((r) => `${r.name}: ${r.have} de ${r.need}`),
    ];
    const bad = present.size < minStaff || rs.some((r) => r.need > 0 && r.have === 0);
    const warn = rs.some((r) => r.have < r.need);
    return { start: s, label: toHHMM(s), total: present.size, level: bad ? "bad" : warn ? "warn" : "ok", rules: rs, missing };
  });
}

/** Junta tramos seguidos con el mismo faltante: «15:00–17:00 · Cajeras: 1 de 2». */
export function coverageAlerts(slots: SlotCoverage[]): { from: string; to: string; level: Level; text: string }[] {
  const out: { from: string; to: string; level: Level; text: string; end: number }[] = [];
  for (const s of slots) {
    if (s.level === "ok") continue;
    const text = s.missing.join(" · ");
    const last = out.at(-1);
    if (last && last.text === text && last.end === s.start) { last.end = s.start + 30; last.to = toHHMM(s.start + 30); continue; }
    out.push({ from: s.label, to: toHHMM(s.start + 30), level: s.level, text, end: s.start + 30 });
  }
  return out.map(({ end: _e, ...r }) => r);
}

/** Resumen mañana / tarde por grupo (para la tabla semanal): mínimo de personas presentes en cada mitad. */
export function halfSummary(h: BranchHours, slots: SlotCoverage[]) {
  const midday = toMin(h.middayTime || DEFAULT_MIDDAY);
  const half = (morning: boolean) => {
    const ss = slots.filter((s) => (s.start < midday) === morning);
    if (!ss.length) return null;
    const worst = ss.reduce<Level>((w, s) => (s.level === "bad" || w === "bad" ? "bad" : s.level === "warn" || w === "warn" ? "warn" : "ok"), "ok");
    return { level: worst, minTotal: Math.min(...ss.map((s) => s.total)), rules: ss[0]!.rules.map((r, i) => ({ name: r.name, need: r.need, minHave: Math.min(...ss.map((s) => s.rules[i]!.have)) })) };
  };
  return { morning: half(true), afternoon: half(false) };
}

/**
 * Sugerencias: para cada grupo con faltante, quién de esos puestos está libre ese día
 * (sin turno, sin descanso y sin ausencia).
 */
export function suggestions(slots: SlotCoverage[], rules: CoverageRuleInput[], free: { id: string; name: string; positionId: string | null }[], minStaffShort: boolean) {
  const short = new Set(slots.flatMap((s) => s.rules.filter((r) => r.have < r.need).map((r) => r.id)));
  const out: { rule: string; names: string[] }[] = [];
  for (const r of rules) {
    if (!short.has(r.id)) continue;
    out.push({ rule: r.name, names: free.filter((f) => f.positionId && r.positionIds.includes(f.positionId)).map((f) => f.name) });
  }
  if (minStaffShort) out.push({ rule: "Tienda", names: free.map((f) => f.name) });
  return out;
}
