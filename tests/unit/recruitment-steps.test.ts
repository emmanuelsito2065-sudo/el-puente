import { describe, expect, it } from "vitest";
import { candidateStep, trialEndDate, verifiedReferences, type CandidateProgress } from "@/lib/recruitment";

const base: CandidateProgress = { status: "RECEIVED", screeningPassed: null, formResult: null, references: [], interviews: [], trialDuration: null };

describe("Reclutamiento 10 pasos: paso de cada candidato", () => {
  it("avanza 4 → 8 según lo registrado", () => {
    expect(candidateStep(base)).toBe(4);
    expect(candidateStep({ ...base, screeningPassed: true })).toBe(5);
    expect(candidateStep({ ...base, screeningPassed: true, formResult: "PASS" })).toBe(6);
    const refs = [{ result: "POSITIVE" }, { result: "NEUTRAL" }];
    expect(candidateStep({ ...base, screeningPassed: true, formResult: "PASS", references: refs })).toBe(7);
    expect(candidateStep({ ...base, screeningPassed: true, formResult: "PASS", references: refs, interviews: [{ status: "COMPLETED" }] })).toBe(8);
  });
  it("las referencias sin contacto o pendientes no cuentan", () => {
    expect(verifiedReferences([{ result: "PENDING" }, { result: "UNREACHABLE" }, { result: "POSITIVE" }])).toBe(1);
    expect(candidateStep({ ...base, screeningPassed: true, formResult: "PASS", references: [{ result: "POSITIVE" }, { result: "PENDING" }] })).toBe(6);
  });
  it("seleccionado = periodo de prueba; contratado = capacitación; descartado = fuera", () => {
    expect(candidateStep({ ...base, status: "SELECTED" })).toBe(9);
    expect(candidateStep({ ...base, status: "HIRED" })).toBe(10);
    expect(candidateStep({ ...base, status: "REJECTED" })).toBe("OUT");
    expect(candidateStep({ ...base, screeningPassed: false })).toBe("OUT");
    expect(candidateStep({ ...base, screeningPassed: true, formResult: "FAIL" })).toBe("OUT");
  });
});

describe("fin del periodo de prueba", () => {
  it("1, 2 y 3 meses (último día incluido)", () => {
    expect(trialEndDate("2026-01-10", "1M")).toBe("2026-02-09");
    expect(trialEndDate("2026-01-10", "2M")).toBe("2026-03-09");
    expect(trialEndDate("2026-01-10", "3M")).toBe("2026-04-09");
    expect(trialEndDate("2026-01-10", null)).toBe("2026-02-09");
  });
  it("meses cortos", () => {
    expect(trialEndDate("2026-01-31", "1M")).toBe("2026-02-27");
  });
});
