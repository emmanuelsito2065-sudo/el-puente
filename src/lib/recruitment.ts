/** Reglas puras del proceso de reclutamiento (probadas en tests/unit/recruitment.test.ts). */
import { dec, D, type Dec } from "@/lib/money";

export type AppStatus =
  | "RECEIVED" | "IN_REVIEW" | "SHORTLISTED" | "QUESTIONNAIRE_PENDING" | "INTERVIEW_SCHEDULED"
  | "IN_EVALUATION" | "SELECTED" | "REJECTED" | "HIRED" | "CANCELLED";

/** Transiciones manuales permitidas. HIRED solo se alcanza mediante la contratación formal. */
export const TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  RECEIVED: ["IN_REVIEW", "REJECTED", "CANCELLED"],
  IN_REVIEW: ["SHORTLISTED", "REJECTED", "CANCELLED"],
  SHORTLISTED: ["QUESTIONNAIRE_PENDING", "INTERVIEW_SCHEDULED", "IN_EVALUATION", "REJECTED", "CANCELLED"],
  QUESTIONNAIRE_PENDING: ["INTERVIEW_SCHEDULED", "IN_EVALUATION", "REJECTED", "CANCELLED"],
  INTERVIEW_SCHEDULED: ["IN_EVALUATION", "REJECTED", "CANCELLED"],
  IN_EVALUATION: ["INTERVIEW_SCHEDULED", "QUESTIONNAIRE_PENDING", "SELECTED", "REJECTED", "CANCELLED"],
  SELECTED: ["IN_EVALUATION", "REJECTED", "CANCELLED"],
  REJECTED: [],
  HIRED: [],
  CANCELLED: [],
};

/** Estados que representan una decisión y requieren permiso de aprobación. */
export const DECISION_STATUSES: AppStatus[] = ["SELECTED", "REJECTED"];

export function canTransition(from: AppStatus, to: AppStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export interface ScoringQuestion {
  id: string;
  weight: string | number | { toString(): string };
  type: "SINGLE_CHOICE" | "SCALE" | "TEXT";
  isActive: boolean;
  required: boolean;
  options: { id: string; score: string | number | { toString(): string } }[];
}

export interface ScoringAnswer {
  questionId: string;
  optionId?: string | null;
  textAnswer?: string | null;
}

export interface ScoreResult {
  total: Dec;
  max: Dec;
  percentage: Dec;
  perQuestion: { questionId: string; optionId: string | null; textAnswer: string | null; score: Dec | null }[];
  missing: string[];
}

/**
 * Puntaje = Σ (puntaje de la opción elegida × ponderación) / Σ (puntaje máximo × ponderación).
 * Las preguntas abiertas (TEXT) no se puntúan automáticamente.
 * El resultado es un insumo de apoyo: la decisión siempre la toma una persona.
 */
export function scoreQuestionnaire(questions: ScoringQuestion[], answers: ScoringAnswer[]): ScoreResult {
  const byQ = new Map(answers.map((a) => [a.questionId, a]));
  let total = new D(0);
  let max = new D(0);
  const perQuestion: ScoreResult["perQuestion"] = [];
  const missing: string[] = [];
  for (const q of questions.filter((x) => x.isActive)) {
    const a = byQ.get(q.id);
    const w = dec(q.weight);
    if (q.type === "TEXT") {
      const text = a?.textAnswer?.trim() || null;
      if (q.required && !text) missing.push(q.id);
      perQuestion.push({ questionId: q.id, optionId: null, textAnswer: text, score: null });
      continue;
    }
    const qMax = q.options.reduce<Dec>((m, o) => D.max(m, dec(o.score)), new D(0));
    max = max.plus(qMax.times(w));
    const opt = a?.optionId ? q.options.find((o) => o.id === a.optionId) : undefined;
    if (!opt) {
      if (q.required) missing.push(q.id);
      perQuestion.push({ questionId: q.id, optionId: null, textAnswer: null, score: null });
      continue;
    }
    const s = dec(opt.score).times(w);
    total = total.plus(s);
    perQuestion.push({ questionId: q.id, optionId: opt.id, textAnswer: null, score: s.toDecimalPlaces(2) });
  }
  const percentage = max.isZero() ? new D(0) : total.div(max).times(100).toDecimalPlaces(2);
  return { total: total.toDecimalPlaces(2), max: max.toDecimalPlaces(2), percentage, perQuestion, missing };
}

/** Puntaje por criterio para mostrar resultados agrupados. */
export function scoreByCriterion(questions: (ScoringQuestion & { criterion: string })[], result: ScoreResult) {
  const map = new Map<string, { got: Dec; max: Dec }>();
  for (const q of questions.filter((x) => x.isActive && x.type !== "TEXT")) {
    const r = result.perQuestion.find((p) => p.questionId === q.id);
    const w = dec(q.weight);
    const qMax = q.options.reduce<Dec>((m, o) => D.max(m, dec(o.score)), new D(0)).times(w);
    const cur = map.get(q.criterion) ?? { got: new D(0), max: new D(0) };
    map.set(q.criterion, { got: cur.got.plus(r?.score ?? 0), max: cur.max.plus(qMax) });
  }
  return [...map.entries()].map(([criterion, v]) => ({ criterion, got: v.got, max: v.max, pct: v.max.isZero() ? null : v.got.div(v.max).times(100).toDecimalPlaces(1) }));
}

// ------------------------------------------------------------------ Método «Reclutamiento 10 pasos» (RC6)

export const RECRUITMENT_STEPS = [
  { n: 1, title: "Descripción del puesto", short: "Descripción", scope: "vacancy" },
  { n: 2, title: "Perfil ideal", short: "Perfil", scope: "vacancy" },
  { n: 3, title: "Publicar la vacante", short: "Publicar", scope: "vacancy" },
  { n: 4, title: "Primer filtro", short: "Filtro", scope: "candidate" },
  { n: 5, title: "Cuestionario exprés", short: "Cuestionario", scope: "candidate" },
  { n: 6, title: "Referencias (mínimo 2)", short: "Referencias", scope: "candidate" },
  { n: 7, title: "Entrevista", short: "Entrevista", scope: "candidate" },
  { n: 8, title: "Elegir a los mejores 2", short: "Elegir", scope: "candidate" },
  { n: 9, title: "Periodo de prueba", short: "Prueba", scope: "candidate" },
  { n: 10, title: "Capacitación", short: "Capacitación", scope: "vacancy" },
] as const;

export const MIN_REFERENCES = 2;

export interface CandidateProgress {
  status: AppStatus;
  screeningPassed: boolean | null;
  formResult: string | null;
  references: { result: string }[];
  interviews: { status: string }[];
  trialDuration: string | null;
}

/** Referencias que cuentan como verificadas (se habló con la persona). */
export function verifiedReferences(refs: { result: string }[]) {
  return refs.filter((r) => r.result === "POSITIVE" || r.result === "NEUTRAL").length;
}

/**
 * Paso del método en el que está un candidato (4 a 10), o «OUT» si ya no sigue en el proceso.
 * Es una guía para ordenar el trabajo: las decisiones siempre las registra una persona.
 */
export function candidateStep(a: CandidateProgress): number | "OUT" {
  if (a.status === "REJECTED" || a.status === "CANCELLED" || a.screeningPassed === false || a.formResult === "FAIL") return "OUT";
  if (a.status === "HIRED") return 10;
  if (a.status === "SELECTED") return 9;
  if (a.screeningPassed == null) return 4;
  if (a.formResult == null) return 5;
  if (verifiedReferences(a.references) < MIN_REFERENCES) return 6;
  if (!a.interviews.some((i) => i.status === "COMPLETED")) return 7;
  return 8;
}

/** Fin del periodo de prueba a partir de la fecha de inicio (YYYY-MM-DD) y la duración acordada. */
export function trialEndDate(start: string, duration: string | null): string {
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  const months = duration === "2M" ? 2 : duration === "3M" ? 3 : 1;
  const end = new Date(Date.UTC(y, m - 1 + months, d));
  // Si el mes destino es más corto (31 → 30/28), JS se pasa al siguiente mes: se ajusta al último día.
  if (end.getUTCDate() !== d) end.setUTCDate(0);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
