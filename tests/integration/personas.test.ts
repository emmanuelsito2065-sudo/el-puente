/**
 * Sección 2 (Personas): las sucursales nunca se mezclan en horarios, capacitación, reclutamiento
 * y desempeño; y reglas clave de la cuadrícula de horarios y de la autoevaluación.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser, adminCtx } from "./helpers";
import type { AuthContext } from "@/server/authz";
import { setCell, copyWeek, saveCoverageRule, saveShiftTemplate, saveBranchHours, planMonth } from "@/modules/schedules/grid";
import { branchPlan } from "@/modules/schedules/plan";
import { createTrainingPlan } from "@/modules/training/service";
import { saveRecruitmentStep } from "@/modules/recruitment/steps";
import { createEvaluation, saveEvaluationScores } from "@/modules/performance/service";
import { createPositionTemplate, createSelfEvaluation } from "@/modules/performance/development";

let admin: AuthContext;
let managerJ: AuthContext;
let juarezId = "";
let principalId = "";
let empJ = "";
let empJ2 = "";
let empP = "";
let posJ = "";
let posP = "";
let split = "";
let normal = "";

const nextMonday = () => {
  const d = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7 - ((d.getUTCDay() + 6) % 7));
  return d;
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

async function employee(branchId: string, firstName: string, positionId: string | null) {
  const org = await db.organization.findFirstOrThrow();
  const e = await db.employee.create({ data: { organizationId: org.id, employeeNumber: `S2-${firstName}-${Math.random().toString(36).slice(2, 8)}`, branchId, firstName, lastName: "Prueba", positionId, hireDate: new Date("2026-01-01"), employmentType: "FULL_TIME", status: "ACTIVE" } });
  return e.id;
}

beforeAll(async () => {
  const s = await ensureSeed();
  juarezId = s.juarez.id;
  principalId = s.principal.id;
  admin = await adminCtx();
  managerJ = await makeUser("BRANCH_MANAGER", juarezId);
  posJ = (await db.position.create({ data: { organizationId: s.org.id, branchId: juarezId, title: "Cajero Juárez S2", headcount: 3, responsibilities: { create: [{ description: "Cobrar sin errores", frequency: "DAILY" }, { description: "Corte de caja", frequency: "DAILY", evidence: "Hoja de corte" }] } } })).id;
  posP = (await db.position.create({ data: { organizationId: s.org.id, branchId: principalId, title: "Cajero Principal S2", headcount: 2 } })).id;
  empJ = await employee(juarezId, "Anasdos", posJ);
  empJ2 = await employee(juarezId, "Luisdos", posJ);
  empP = await employee(principalId, "Pedrodos", posP);
  split = (await saveShiftTemplate(admin, { name: "Partido S2", branchId: juarezId, kind: "SPLIT", startTime: "06:30", endTime: "10:30", secondStartTime: "15:00", secondEndTime: "19:00", breakMinutes: 0, color: "#0F766E" })).id;
  normal = (await saveShiftTemplate(admin, { name: "Noche S2", branchId: juarezId, kind: "NORMAL", startTime: "20:00", endTime: "04:00", secondStartTime: null, secondEndTime: null, breakMinutes: 30, color: "#2563EB" })).id;
});

describe("horarios: cuadrícula por sucursal", () => {
  it("el gerente de Juárez planea a su gente pero no a la de otra sucursal", async () => {
    const day = iso(nextMonday());
    await setCell(managerJ, { employeeId: empJ, date: day, op: "SHIFT", shiftId: split, coversEmployeeId: null });
    await expect(setCell(managerJ, { employeeId: empP, date: day, op: "REST", shiftId: null, coversEmployeeId: null })).rejects.toThrow();
    await expect(branchPlan(managerJ, principalId, nextMonday(), 7)).rejects.toThrow();
    await expect(copyWeek(managerJ, { branchId: principalId, from: iso(plus(nextMonday(), -7)), to: day })).rejects.toThrow();
    await expect(saveBranchHours(managerJ, { branchId: principalId, openTime: "07:00", closeTime: "20:00", middayTime: "13:00", minStaff: 1 })).rejects.toThrow();
  });

  it("un turno partido son dos bloques con el mismo grupo; descanso y «dejar vacío» se reemplazan", async () => {
    const day = iso(nextMonday());
    const blocks = await db.shiftAssignment.findMany({ where: { employeeId: empJ, status: "SCHEDULED", date: new Date(day) } });
    expect(blocks).toHaveLength(2);
    expect(blocks[0]!.groupId).toBeTruthy();
    expect(blocks[0]!.groupId).toBe(blocks[1]!.groupId);

    await setCell(managerJ, { employeeId: empJ, date: day, op: "REST", shiftId: null, coversEmployeeId: null });
    expect(await db.shiftAssignment.count({ where: { employeeId: empJ, status: "SCHEDULED", date: new Date(day) } })).toBe(0);
    expect(await db.shiftAssignment.count({ where: { employeeId: empJ, status: "CANCELLED", date: new Date(day) } })).toBe(2); // se conservan
    expect(await db.dayOff.count({ where: { employeeId: empJ, type: "REST", startDate: new Date(day) } })).toBe(1);

    await setCell(managerJ, { employeeId: empJ, date: day, op: "CLEAR", shiftId: null, coversEmployeeId: null });
    expect(await db.dayOff.count({ where: { employeeId: empJ, type: "REST", startDate: new Date(day) } })).toBe(0);
    expect(await db.auditLog.count({ where: { entityType: "ScheduleCell", entityId: `${empJ}:${day}` } })).toBe(3);
  });

  it("no deja poner un turno que choca con el del día anterior ni encima de vacaciones", async () => {
    const mon = nextMonday();
    await setCell(managerJ, { employeeId: empJ2, date: iso(mon), op: "SHIFT", shiftId: normal, coversEmployeeId: null }); // 20:00–04:00
    const early = await saveShiftTemplate(admin, { name: "Madrugada S2", branchId: juarezId, kind: "NORMAL", startTime: "03:00", endTime: "09:00", secondStartTime: null, secondEndTime: null, breakMinutes: 0, color: "#2563EB" });
    await expect(setCell(managerJ, { employeeId: empJ2, date: iso(plus(mon, 1)), op: "SHIFT", shiftId: early.id, coversEmployeeId: null })).rejects.toThrow(/choca/);
    await db.dayOff.create({ data: { employeeId: empJ2, startDate: plus(mon, 3), endDate: plus(mon, 5), type: "VACATION", status: "APPROVED" } });
    await expect(setCell(managerJ, { employeeId: empJ2, date: iso(plus(mon, 4)), op: "SHIFT", shiftId: split, coversEmployeeId: null })).rejects.toThrow(/Ausencias/);
  });

  it("una plantilla o regla de otra sucursal no se puede usar", async () => {
    const pShift = await saveShiftTemplate(admin, { name: "Solo Principal", branchId: principalId, kind: "NORMAL", startTime: "08:00", endTime: "16:00", secondStartTime: null, secondEndTime: null, breakMinutes: 30, color: "#2563EB" });
    await expect(setCell(managerJ, { employeeId: empJ, date: iso(plus(nextMonday(), 2)), op: "SHIFT", shiftId: pShift.id, coversEmployeeId: null })).rejects.toThrow(/otra sucursal/);
    await expect(saveCoverageRule(managerJ, { branchId: juarezId, name: "Cajeras", positionIds: [posP], minMorning: 2, minAfternoon: 2 })).rejects.toThrow(/sucursal/);
    await saveCoverageRule(managerJ, { branchId: juarezId, name: "Cajeras", positionIds: [posJ], minMorning: 2, minAfternoon: 2 });
  });

  it("la cobertura solo cuenta gente de la sucursal y marca lo que falta", async () => {
    const plan = await branchPlan(managerJ, juarezId, nextMonday(), 7);
    expect(plan.employees.every((e) => e.id !== empP)).toBe(true);
    expect(plan.rules.map((r) => r.name)).toContain("Cajeras");
    expect(plan.days[0]!.alerts.length).toBeGreaterThan(0);
  });

  it("llenar el mes solo usa días vacíos y rota entre personas del mismo puesto", async () => {
    const base = nextMonday();
    await setCell(managerJ, { employeeId: empJ, date: iso(plus(base, 2)), op: "SHIFT", shiftId: split, coversEmployeeId: null });
    const target = plus(base, 7);
    const month = iso(target).slice(0, 7);
    const before = await db.shiftAssignment.count({ where: { branchId: juarezId, status: "SCHEDULED" } });
    const r = await planMonth(managerJ, { branchId: juarezId, baseWeek: iso(base), month, rotate: true });
    expect(r.created).toBeGreaterThan(0);
    expect(await db.shiftAssignment.count({ where: { branchId: juarezId, status: "SCHEDULED" } })).toBeGreaterThan(before);
    expect(await db.shiftAssignment.count({ where: { employeeId: empP, status: "SCHEDULED" } })).toBe(0);
  });
});

describe("capacitación y reclutamiento por sucursal", () => {
  it("el gerente de Juárez no crea planes de capacitación para otra sucursal", async () => {
    await expect(createTrainingPlan(managerJ, { employeeId: empP, trainerEmployeeId: null, startDate: iso(new Date()), duration: "1M", goal: null })).rejects.toThrow();
    const ok = await createTrainingPlan(managerJ, { employeeId: empJ, trainerEmployeeId: empJ2, startDate: iso(new Date()), duration: "1M", goal: null });
    expect(await db.trainingPlanItem.count({ where: { planId: ok.id } })).toBeGreaterThanOrEqual(2); // responsabilidades del puesto
    await expect(createTrainingPlan(managerJ, { employeeId: empJ, trainerEmployeeId: empP, startDate: iso(new Date()), duration: "1M", goal: null })).rejects.toThrow();
  });

  it("los pasos de reclutamiento de una vacante de otra sucursal están bloqueados", async () => {
    const org = await db.organization.findFirstOrThrow();
    const v = await db.jobVacancy.create({ data: { organizationId: org.id, branchId: principalId, title: "Vacante Principal S2", description: "", publicSlug: `vp-s2-${Date.now()}` } });
    await expect(saveRecruitmentStep(managerJ, { vacancyId: v.id, step: 1, completed: false, positionId: null, functions: "x", requirements: "y", offer: null } as never)).rejects.toThrow();
  });
});

describe("desempeño: plantilla por puesto y autoevaluación", () => {
  it("la plantilla del puesto trae criterios generales y uno por responsabilidad", async () => {
    const t = await createPositionTemplate(admin, { positionId: posJ });
    const crit = await db.evaluationCriterion.findMany({ where: { templateId: t.id } });
    expect(crit.filter((c) => c.isGeneral)).toHaveLength(5);
    expect(crit.filter((c) => !c.isGeneral).map((c) => c.name).sort()).toEqual(["Cobrar sin errores", "Corte de caja"]);
    await expect(createPositionTemplate(admin, { positionId: posJ })).rejects.toThrow(/ya tiene/);
  });

  it("solo la persona evaluada hace y llena su autoevaluación", async () => {
    const t = await db.evaluationTemplate.findFirstOrThrow({ where: { positionId: posJ } });
    const m = await createEvaluation(managerJ, { employeeId: empJ, templateId: t.id, periodStart: "2026-11-01", periodEnd: "2026-11-30" });
    const ana = await makeUser("EMPLOYEE", juarezId, { employeeId: empJ });
    const luis = await makeUser("EMPLOYEE", juarezId, { employeeId: empJ2 });
    await expect(createSelfEvaluation(luis, { id: m.id })).rejects.toThrow();
    const self = await createSelfEvaluation(ana, { id: m.id });
    expect((await createSelfEvaluation(ana, { id: m.id })).id).toBe(self.id); // no se duplica
    const crit = await db.evaluationCriterion.findMany({ where: { templateId: t.id } });
    const scores = Object.fromEntries(crit.map((c) => [c.id, "4"]));
    await expect(saveEvaluationScores(managerJ, { id: self.id, scores, strengths: null, improvements: null, improvementPlan: null, submit: false })).rejects.toThrow();
    await saveEvaluationScores(ana, { id: self.id, scores, strengths: "Cobro rápido", improvements: null, improvementPlan: null, submit: true });
    const saved = await db.evaluation.findUniqueOrThrow({ where: { id: self.id } });
    expect(saved.kind).toBe("SELF");
    expect(saved.status).toBe("SUBMITTED");
    expect(saved.overallScore?.toString()).toBe("4");
  });
});
