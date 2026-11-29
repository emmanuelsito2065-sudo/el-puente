import { describe, it, expect } from "vitest";
import { canTransition, scoreQuestionnaire, scoreByCriterion, TRANSITIONS } from "@/lib/recruitment";
import { evaluateShift, shiftInterval, overlaps } from "@/lib/schedules";
import { computeBonus, weightedScore } from "@/lib/performance";
import { resolveSetting, effectiveRecords } from "@/lib/settings-registry";
import { DEFAULT_QUESTIONNAIRE } from "../../prisma/seed-data/questionnaire";
import { zonedToUtc, formatDate, parseDateOnly, localDateString } from "@/lib/dates";

describe("reclutamiento", () => {
  it("transiciones válidas e inválidas", () => {
    expect(canTransition("RECEIVED", "IN_REVIEW")).toBe(true);
    expect(canTransition("RECEIVED", "HIRED")).toBe(false);
    expect(canTransition("SELECTED", "HIRED")).toBe(false); // solo mediante contratación formal
    expect(TRANSITIONS.HIRED).toHaveLength(0);
    expect(TRANSITIONS.REJECTED).toHaveLength(0);
  });
  it("puntúa con ponderaciones y omite preguntas inactivas y abiertas", () => {
    const qs = [
      { id: "q1", weight: "1", type: "SINGLE_CHOICE" as const, isActive: true, required: true, options: [{ id: "a", score: "0" }, { id: "b", score: "3" }] },
      { id: "q2", weight: "2", type: "SINGLE_CHOICE" as const, isActive: true, required: true, options: [{ id: "c", score: "1" }, { id: "d", score: "3" }] },
      { id: "q3", weight: "5", type: "SINGLE_CHOICE" as const, isActive: false, required: true, options: [{ id: "e", score: "3" }] },
      { id: "q4", weight: "1", type: "TEXT" as const, isActive: true, required: false, options: [] },
    ];
    const r = scoreQuestionnaire(qs, [{ questionId: "q1", optionId: "b" }, { questionId: "q2", optionId: "c" }, { questionId: "q4", textAnswer: "hola" }]);
    expect(r.total.toFixed(2)).toBe("5.00"); // 3*1 + 1*2
    expect(r.max.toFixed(2)).toBe("9.00"); // 3*1 + 3*2
    expect(r.percentage.toFixed(2)).toBe("55.56");
    expect(r.missing).toHaveLength(0);
  });
  it("reporta preguntas obligatorias sin respuesta", () => {
    const r = scoreQuestionnaire([{ id: "q1", weight: 1, type: "SINGLE_CHOICE", isActive: true, required: true, options: [{ id: "a", score: 1 }] }], []);
    expect(r.missing).toEqual(["q1"]);
  });
  it("el cuestionario inicial tiene 40 preguntas con opciones válidas", () => {
    expect(DEFAULT_QUESTIONNAIRE.questions).toHaveLength(40);
    for (const q of DEFAULT_QUESTIONNAIRE.questions) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(Math.max(...q.options.map((o) => o[1]))).toBe(3);
    }
    const full = DEFAULT_QUESTIONNAIRE.questions.map((q, i) => ({ id: `q${i}`, criterion: q.criterion, weight: 1, type: "SINGLE_CHOICE" as const, isActive: true, required: true, options: q.options.map((o, j) => ({ id: `q${i}o${j}`, score: o[1] })) }));
    const best = full.map((q) => ({ questionId: q.id, optionId: q.options.reduce((b, o) => (Number(o.score) > Number(b.score) ? o : b)).id }));
    const r = scoreQuestionnaire(full, best);
    expect(r.percentage.toFixed(2)).toBe("100.00");
    expect(scoreByCriterion(full, r).every((c) => c.pct?.toFixed(0) === "100")).toBe(true);
  });
});

describe("horarios", () => {
  const tz = "America/Mazatlan"; // UTC-7 sin horario de verano
  it("convierte horas locales a UTC y maneja turnos nocturnos", () => {
    const i = shiftInterval("2026-03-10", "08:00", "16:00", tz);
    expect(i.start.toISOString()).toBe("2026-03-10T15:00:00.000Z");
    const n = shiftInterval("2026-03-10", "22:00", "06:00", tz);
    expect(n.end.toISOString()).toBe("2026-03-11T13:00:00.000Z");
    expect(n.end > n.start).toBe(true);
  });
  it("detecta traslapes, ausencias, descanso mínimo y horas semanales", () => {
    const rules = { minRestHours: 10, maxWeeklyHours: 16 };
    const a = shiftInterval("2026-03-10", "08:00", "16:00", tz);
    const overlap = shiftInterval("2026-03-10", "15:00", "20:00", tz);
    expect(evaluateShift(overlap, [a], [], rules).errors.length).toBe(1);
    const off = { start: new Date("2026-03-12T00:00:00Z"), end: new Date("2026-03-13T00:00:00Z"), label: "vacaciones" };
    expect(evaluateShift(shiftInterval("2026-03-11", "20:00", "23:00", tz), [], [off], rules).errors.join()).toMatch(/vacaciones/);
    const shortRest = shiftInterval("2026-03-10", "22:00", "23:30", tz);
    expect(evaluateShift(shortRest, [a], [], rules).warnings.join()).toMatch(/Descanso/);
    const third = shiftInterval("2026-03-12", "08:00", "16:00", tz);
    const second = shiftInterval("2026-03-11", "08:00", "16:00", tz);
    expect(evaluateShift(third, [a, second], [], rules).warnings.join()).toMatch(/semana/);
    expect(overlaps(a, second)).toBe(false);
  });
});

describe("desempeño y bonos", () => {
  it("promedio ponderado ignorando criterios no aplicables", () => {
    expect(weightedScore([{ score: "5", weight: "2" }, { score: "3", weight: "1" }, { score: null, weight: "10" }])?.toFixed(2)).toBe("4.33");
    expect(weightedScore([{ score: null, weight: 1 }])).toBeNull();
    expect(() => weightedScore([{ score: "6", weight: 1 }])).toThrow();
  });
  it("calcula bono con tope por regla y mínimo de cumplimiento", () => {
    const r = computeBonus("1000", "80", [{ target: "100", weight: "1", achieved: "150" }, { target: "50", weight: "1", achieved: "40" }]);
    expect(r.perRule.map((x) => x.toFixed(0))).toEqual(["120", "80"]);
    expect(r.achievement.toFixed(2)).toBe("100.00");
    expect(r.amount.toFixed(2)).toBe("1000.00");
    const low = computeBonus("1000", "80", [{ target: "100", weight: "1", achieved: "70" }]);
    expect(low.eligible).toBe(false);
    expect(low.amount.toFixed(2)).toBe("0.00");
  });
});

describe("herencia de configuración", () => {
  const stored = [
    { key: "finance.approvalThreshold", branchId: null, value: "8000.00" },
    { key: "finance.approvalThreshold", branchId: "juarez", value: "3000.00" },
    { key: "documents.maxUploadMb", branchId: "juarez", value: 50 },
  ];
  it("excepción de sucursal > corporativo > valor del sistema", () => {
    expect(resolveSetting("finance.approvalThreshold", stored, "juarez")).toMatchObject({ value: "3000.00", source: "BRANCH_OVERRIDE", corporateValue: "8000.00" });
    expect(resolveSetting("finance.approvalThreshold", stored, "principal")).toMatchObject({ value: "8000.00", source: "CORPORATE" });
    expect(resolveSetting("schedules.minRestHours", stored, "principal")).toMatchObject({ value: 10, source: "DEFAULT" });
  });
  it("parámetros no sobrescribibles ignoran excepciones", () => {
    expect(resolveSetting("documents.maxUploadMb", stored, "juarez")).toMatchObject({ value: 10, source: "DEFAULT" });
  });
  it("registros heredados: corporativo, excepción y propio", () => {
    const recs = [
      { id: "c1", branchId: null, baseId: null }, { id: "c2", branchId: null, baseId: null },
      { id: "o1", branchId: "juarez", baseId: "c2" }, { id: "b1", branchId: "juarez", baseId: null }, { id: "x1", branchId: "otra", baseId: "c1" },
    ];
    const eff = effectiveRecords(recs, "juarez");
    expect(eff.map((r) => `${r.id}:${r.inheritance}`).sort()).toEqual(["b1:BRANCH_ONLY", "c1:CORPORATE", "o1:BRANCH_OVERRIDE"]);
  });
});

describe("fechas", () => {
  it("formato DD/MM/AAAA y zona horaria", () => {
    expect(formatDate(parseDateOnly("2026-01-05"))).toBe("05/01/2026");
    expect(zonedToUtc("2026-06-01", "00:30", "America/Mazatlan").toISOString()).toBe("2026-06-01T07:30:00.000Z");
    expect(localDateString(new Date("2026-06-01T05:00:00Z"), "America/Mazatlan")).toBe("2026-05-31");
  });
});
