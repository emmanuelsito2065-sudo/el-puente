import { describe, expect, it } from "vitest";
import { dayCoverage, coverageAlerts, halfSummary, slotStarts, suggestions, toMin, type CoverageRuleInput, type WorkBlock } from "@/lib/coverage";

const H = { openTime: "06:30", closeTime: "19:00", middayTime: "12:00", minStaff: 1 };
const R: CoverageRuleInput[] = [
  { id: "caj", name: "Cajeras", positionIds: ["P_CAJ"], minMorning: 2, minAfternoon: 2 },
  { id: "rep", name: "Reparto y carga", positionIds: ["P_REP"], minMorning: 2, minAfternoon: 2 },
];
const blk = (employeeId: string, positionId: string, a: string, b: string): WorkBlock => ({ employeeId, positionId, start: toMin(a), end: toMin(b) });

describe("cobertura por tramos de 30 minutos", () => {
  it("tramos de 6:30 a 19:00 = 25", () => {
    const s = slotStarts(H);
    expect(s.length).toBe(25);
    expect(s[0]).toBe(toMin("06:30"));
    expect(s.at(-1)).toBe(toMin("18:30"));
  });

  it("sin nadie = rojo; con todo cubierto = verde", () => {
    expect(dayCoverage(H, R, []).every((s) => s.level === "bad")).toBe(true);
    const full = [
      blk("a", "P_CAJ", "06:30", "19:00"), blk("b", "P_CAJ", "06:30", "19:00"),
      blk("c", "P_REP", "06:30", "19:00"), blk("d", "P_REP", "06:30", "19:00"),
    ];
    expect(dayCoverage(H, R, full).every((s) => s.level === "ok")).toBe(true);
  });

  it("una sola cajera = amarillo; cero repartidores = rojo", () => {
    const blocks = [blk("a", "P_CAJ", "06:30", "19:00"), blk("c", "P_REP", "06:30", "19:00"), blk("d", "P_REP", "06:30", "19:00")];
    const s = dayCoverage(H, R, blocks);
    expect(s[0]!.level).toBe("warn");
    expect(s[0]!.missing).toContain("Cajeras: 1 de 2");
    const noRep = dayCoverage(H, R, [blk("a", "P_CAJ", "06:30", "19:00"), blk("b", "P_CAJ", "06:30", "19:00")]);
    expect(noRep[0]!.level).toBe("bad");
  });

  it("turno partido deja hueco al mediodía y se agrupa en una alerta", () => {
    const blocks = [
      blk("a", "P_CAJ", "06:30", "10:30"), blk("a", "P_CAJ", "15:00", "19:00"),
      blk("b", "P_CAJ", "06:30", "19:00"), blk("c", "P_REP", "06:30", "19:00"), blk("d", "P_REP", "06:30", "19:00"),
    ];
    const alerts = coverageAlerts(dayCoverage(H, R, blocks));
    expect(alerts).toEqual([{ from: "10:30", to: "15:00", level: "warn", text: "Cajeras: 1 de 2" }]);
  });

  it("la tienda nunca debe quedar vacía (mínimo total)", () => {
    const s = dayCoverage({ ...H, minStaff: 1 }, [], [blk("a", "X", "06:30", "12:00")]);
    expect(s.find((x) => x.label === "12:00")!.level).toBe("bad");
    expect(s.find((x) => x.label === "12:00")!.missing).toEqual(["Tienda: 0 de 1"]);
  });

  it("resumen mañana/tarde y sugerencias de quién está libre", () => {
    const blocks = [blk("a", "P_CAJ", "06:30", "14:30"), blk("b", "P_CAJ", "06:30", "14:30"), blk("c", "P_REP", "06:30", "19:00"), blk("d", "P_REP", "06:30", "19:00")];
    const slots = dayCoverage(H, R, blocks);
    const sum = halfSummary(H, slots);
    expect(sum.morning!.level).toBe("ok");
    expect(sum.afternoon!.level).toBe("bad");
    const sug = suggestions(slots, R, [{ id: "e", name: "Eva", positionId: "P_CAJ" }, { id: "f", name: "Fer", positionId: "P_REP" }], false);
    expect(sug).toEqual([{ rule: "Cajeras", names: ["Eva"] }]);
  });
});
