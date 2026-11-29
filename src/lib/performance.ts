/** Cálculos puros de desempeño y bonos (probados en tests/unit/performance.test.ts). */
import { dec, D, round2, type Dec, type DecimalLike } from "@/lib/money";

/** Promedio ponderado de calificaciones 1-5. Criterios sin calificación no cuentan. */
export function weightedScore(items: { score: DecimalLike | null | undefined; weight: DecimalLike }[]): Dec | null {
  let num = new D(0);
  let den = new D(0);
  for (const i of items) {
    if (i.score === null || i.score === undefined || i.score === "") continue;
    const s = dec(i.score);
    if (s.lt(1) || s.gt(5)) throw new Error("Calificación fuera de rango (1-5)");
    num = num.plus(s.times(dec(i.weight)));
    den = den.plus(dec(i.weight));
  }
  return den.isZero() ? null : num.div(den).toDecimalPlaces(2);
}

export const MAX_RULE_ACHIEVEMENT = 120; // tope por regla (%)

export interface BonusRuleInput {
  target: DecimalLike;
  weight: DecimalLike;
  achieved: DecimalLike;
}

/**
 * Cumplimiento por regla = min(logrado / meta × 100, 120%).
 * Cumplimiento total = promedio ponderado de reglas.
 * Monto = base × cumplimiento / 100, solo si cumplimiento >= mínimo del plan; si no, 0.
 * El monto calculado es una propuesta: requiere aprobación de un usuario distinto a quien lo registró.
 */
export function computeBonus(base: DecimalLike, minAchievement: DecimalLike, rules: BonusRuleInput[]) {
  const perRule = rules.map((r) => {
    const t = dec(r.target);
    const pct = t.isZero() ? new D(0) : D.min(dec(r.achieved).div(t).times(100), MAX_RULE_ACHIEVEMENT);
    return { pct: D.max(pct, 0).toDecimalPlaces(2), weight: dec(r.weight) };
  });
  const totalW = perRule.reduce((s, r) => s.plus(r.weight), new D(0));
  const achievement = totalW.isZero() ? new D(0) : perRule.reduce((s, r) => s.plus(r.pct.times(r.weight)), new D(0)).div(totalW).toDecimalPlaces(2);
  const eligible = achievement.gte(dec(minAchievement));
  const amount = eligible ? round2(dec(base).times(achievement).div(100)) : new D(0);
  return { perRule: perRule.map((r) => r.pct), achievement, eligible, amount };
}
