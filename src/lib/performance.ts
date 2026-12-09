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

// ------------------------------------------------------------------ Escala y criterios (Sección 2)

/** Qué significa cada calificación, en palabras sencillas (se muestra al evaluar). */
export const SCALE: Record<1 | 2 | 3 | 4 | 5, { name: string; meaning: string }> = {
  1: { name: "Insuficiente", meaning: "No lo hace o lo hace mal casi siempre. Necesita ayuda urgente." },
  2: { name: "Por mejorar", meaning: "Lo hace a veces o con errores frecuentes. Necesita capacitación." },
  3: { name: "Cumple", meaning: "Lo hace bien la mayoría de las veces. Es lo esperado del puesto." },
  4: { name: "Supera", meaning: "Lo hace bien siempre y a veces más de lo que se le pide." },
  5: { name: "Sobresaliente", meaning: "Es ejemplo para los demás; enseña y propone mejoras." },
};

/** Calificación por debajo de la cual se sugiere un plan de capacitación. */
export const TRAINING_THRESHOLD = 3;

/** Criterios generales: aplican a todos los puestos. */
export const GENERAL_CRITERIA: { name: string; description: string; guide: Record<"1" | "3" | "5", string> }[] = [
  { name: "Puntualidad y asistencia", description: "Llega a tiempo, no falta sin avisar y respeta su horario.", guide: { "1": "Llega tarde o falta seguido sin avisar.", "3": "Casi siempre llega a tiempo y avisa cuando falta.", "5": "Nunca llega tarde y cubre a otros cuando se necesita." } },
  { name: "Trato al cliente", description: "Saluda, atiende con amabilidad y resuelve dudas.", guide: { "1": "Es descortés o ignora a los clientes.", "3": "Atiende con amabilidad.", "5": "Los clientes lo buscan y lo recomiendan." } },
  { name: "Trabajo en equipo", description: "Ayuda a sus compañeros y se comunica bien.", guide: { "1": "Genera conflictos o no ayuda.", "3": "Colabora cuando se le pide.", "5": "Ayuda sin que se lo pidan y une al equipo." } },
  { name: "Orden y limpieza", description: "Mantiene limpia y ordenada su área de trabajo.", guide: { "1": "Su área está sucia o desordenada.", "3": "Mantiene su área en orden.", "5": "Su área es ejemplo y ayuda a ordenar otras." } },
  { name: "Sigue los procedimientos", description: "Hace las cosas como dicen los procedimientos de la empresa.", guide: { "1": "No sigue los procedimientos.", "3": "Los sigue casi siempre.", "5": "Los domina y propone mejoras." } },
];

export function scaleName(score: DecimalLike | null | undefined): string | null {
  if (score === null || score === undefined || score === "") return null;
  // Se redondea hacia abajo: 2.9 todavía no llega a «Cumple».
  const n = Math.min(5, Math.max(1, Math.floor(Number(dec(score)))));
  return SCALE[n as 1 | 2 | 3 | 4 | 5].name;
}

/**
 * Compara la autoevaluación con la del jefe por criterio.
 * Diferencia = jefe − colaborador. Se marca cuando difieren por 2 puntos o más (conviene platicarlo).
 */
export function compareEvaluations(
  criteria: { id: string; name: string }[],
  manager: Record<string, DecimalLike | undefined>,
  self: Record<string, DecimalLike | undefined>,
) {
  return criteria.map((c) => {
    const m = manager[c.id] !== undefined ? Number(dec(manager[c.id]!)) : null;
    const s = self[c.id] !== undefined ? Number(dec(self[c.id]!)) : null;
    const diff = m !== null && s !== null ? m - s : null;
    return { id: c.id, name: c.name, manager: m, self: s, diff, talk: diff !== null && Math.abs(diff) >= 2 };
  });
}

/** Criterios donde salió bajo (para el plan de capacitación). */
export function weakCriteria(results: { name: string; score: DecimalLike }[]) {
  return results.filter((r) => dec(r.score).lt(TRAINING_THRESHOLD)).map((r) => r.name);
}
