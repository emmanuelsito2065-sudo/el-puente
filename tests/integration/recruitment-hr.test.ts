import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser, adminCtx } from "./helpers";
import { saveVacancy, setVacancyStatus, submitPublicApplication, changeApplicationStatus, sendQuestionnaire, submitQuestionnaire, saveInterview, recordInterviewResult, saveReference, hireApplicant } from "@/modules/recruitment/service";
import { createEmployee, updateEmployee, terminateEmployee, redactEmployee } from "@/modules/hr/service";
import { setSetting } from "@/server/services/settings";
import type { AuthContext } from "@/server/authz";

let juarezId = "";
let hr: AuthContext;
let hr2: AuthContext;
let vacancyId = "";
let slug = "";

const vacancyInput = () => ({
  title: "Auxiliar de piso", branchId: juarezId, departmentId: null, positionId: null, description: "Atención a clientes y acomodo de mercancía.", responsibilities: null,
  requirements: null, candidateProfile: null, schedule: "L-S 8 a 16", employmentType: "FULL_TIME" as const, salaryMin: "8000.00", salaryMax: "9500.00", showSalary: true,
  openings: 1, closesAt: null, ownerUserId: null, questionnaireId: null,
});
const applicant = (email: string) => ({
  slug, firstName: "Ana", lastName: "López", email, phone: "6691234567", city: "Mazatlán", experience: "2 años en tienda", education: "Preparatoria",
  availability: "Inmediata", expectedSalary: null, coverLetter: null, privacyAccepted: true as const,
});

beforeAll(async () => {
  const { juarez } = await ensureSeed();
  juarezId = juarez.id;
  hr = await makeUser("HR", null);
  hr2 = await makeUser("HR", null);
});

describe("flujo completo de reclutamiento", () => {
  it("no se publica sin aviso de privacidad (decisión pendiente de la dirección)", async () => {
    const v = await saveVacancy(hr, vacancyInput());
    vacancyId = v.id;
    slug = (await db.jobVacancy.findUniqueOrThrow({ where: { id: v.id } })).publicSlug;
    await expect(setVacancyStatus(hr, { id: v.id, status: "PUBLISHED" })).rejects.toThrow(/aviso de privacidad/);
    await setSetting(await adminCtx(), { key: "recruitment.privacyNotice", value: "Aviso de privacidad de prueba.", branchId: null });
    await setVacancyStatus(hr, { id: v.id, status: "PUBLISHED" });
  });

  it("recibe solicitudes públicas sin cuenta y evita duplicados", async () => {
    const r = await submitPublicApplication(applicant("ana@example.com"), { ip: "10.0.0.1" });
    const a = await db.application.findUniqueOrThrow({ where: { id: r.id }, include: { events: true } });
    expect(a.status).toBe("RECEIVED");
    expect(a.privacyNoticeVersion).toBe("1.0");
    expect(a.events).toHaveLength(1);
    await expect(submitPublicApplication(applicant("ana@example.com"), { ip: "10.0.0.1" })).rejects.toThrow(/Ya recibimos/);
  });

  it("aplica transiciones válidas, cuestionario, entrevista, referencias y contratación", async () => {
    const a = await db.application.findFirstOrThrow({ where: { email: "ana@example.com" } });
    await expect(changeApplicationStatus(hr, { id: a.id, status: "SELECTED" })).rejects.toThrow(/No es posible/);
    await changeApplicationStatus(hr, { id: a.id, status: "IN_REVIEW" });
    await changeApplicationStatus(hr, { id: a.id, status: "SHORTLISTED" });
    const { token } = await sendQuestionnaire(hr, a.id);
    const q = await db.questionnaire.findFirstOrThrow({ where: { isDefault: true }, include: { questions: { include: { options: true } } } });
    expect(q.questions).toHaveLength(40);
    await expect(submitQuestionnaire({ token, answers: {} }, "10.0.0.1")).rejects.toThrow(/obligatorias/);
    const answers = Object.fromEntries(q.questions.map((qq) => [qq.id, qq.options.find((o) => o.score.toNumber() === 3)!.id]));
    await submitQuestionnaire({ token, answers }, "10.0.0.1");
    const resp = await db.questionnaireResponse.findFirstOrThrow({ where: { applicationId: a.id } });
    expect(resp.percentage.toFixed(2)).toBe("100.00");
    await expect(submitQuestionnaire({ token, answers }, "10.0.0.1")).rejects.toThrow(/no es válido/); // un solo uso

    const iv = await saveInterview(hr, { applicationId: a.id, scheduledAt: "2026-12-01T10:00", durationMinutes: 45, location: "Sucursal", interviewerUserId: null, guide: "Preguntas" }, "America/Mazatlan");
    expect((await db.application.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("INTERVIEW_SCHEDULED");
    await recordInterviewResult(hr, { id: iv.id, status: "COMPLETED", notes: "Buena actitud", recommendation: "YES", score0: "4", score1: "5", score2: "4", score3: "", score4: "3" } as never);
    const ivr = await db.interview.findUniqueOrThrow({ where: { id: iv.id }, include: { scores: true } });
    expect(ivr.scores).toHaveLength(4);
    expect(ivr.overallScore?.toFixed(2)).toBe("4.00");
    await saveReference(hr, { applicationId: a.id, name: "Ex jefe", company: "Tienda", relationship: "Supervisor", phone: null, email: null, result: "POSITIVE", notes: null });

    await expect(changeApplicationStatus(hr, { id: a.id, status: "REJECTED" })).rejects.toThrow(/motivo/);
    await changeApplicationStatus(hr, { id: a.id, status: "SELECTED", reason: "Mejor perfil" });
    const res = await hireApplicant(hr, { applicationId: a.id, hireDate: "2026-12-05", positionId: null, departmentId: null, employmentType: "FULL_TIME", salary: "8500.00", payPeriod: "MONTHLY" });
    const emp = await db.employee.findUniqueOrThrow({ where: { id: res.employeeId }, include: { history: true } });
    expect(emp.firstName).toBe("Ana");
    expect(emp.email).toBe("ana@example.com");
    expect(emp.applicationId).toBe(a.id);
    expect(emp.history[0]!.type).toBe("HIRE");
    expect((await db.jobVacancy.findUniqueOrThrow({ where: { id: vacancyId } })).status).toBe("FILLED");
    const events = await db.recruitmentEvent.findMany({ where: { applicationId: a.id } });
    expect(events.map((e) => e.toStatus)).toContain("HIRED");
    await expect(hireApplicant(hr, { applicationId: a.id, hireDate: "2026-12-05", positionId: null, departmentId: null, employmentType: "FULL_TIME", salary: null, payPeriod: null })).rejects.toThrow();
  });

  it("la vacante cubierta ya no recibe solicitudes", async () => {
    await expect(submitPublicApplication(applicant("otro@example.com"), { ip: "10.0.0.2" })).rejects.toThrow(/no está disponible/);
  });
});

describe("expediente de recursos humanos", () => {
  const base = () => ({
    firstName: "Luis", lastName: "Pérez", secondLastName: null, employeeNumber: null, birthDate: null, email: null, phone: null, address: "Calle 1",
    emergencyContactName: null, emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null, branchId: juarezId,
    departmentId: null, positionId: null, managerId: null, hireDate: "2026-01-10", employmentType: "FULL_TIME" as const, salary: "9000.00", payPeriod: "MONTHLY" as const,
    scheduleNotes: null, applicationId: null,
  });

  it("los cambios de compensación y sucursal quedan en el historial sin borrar datos previos", async () => {
    const { principal } = await ensureSeed();
    const e = await createEmployee(hr, base());
    await updateEmployee(hr, { ...base(), id: e.id, employeeNumber: null, salary: "9500.00", branchId: principal.id, changeReason: "Promoción" });
    const h = await db.employeeHistory.findMany({ where: { employeeId: e.id }, orderBy: { createdAt: "asc" } });
    expect(h.map((x) => x.type)).toEqual(expect.arrayContaining(["HIRE", "COMPENSATION_CHANGE", "BRANCH_CHANGE"]));
    await expect(db.employeeHistory.delete({ where: { id: h[0]!.id } })).rejects.toThrow(/solo inserción/);
    await expect(db.employeeHistory.update({ where: { id: h[0]!.id }, data: { description: "x" } })).rejects.toThrow(/solo inserción/);
  });

  it("un gerente sin permiso de compensación no la ve ni la sobrescribe", async () => {
    const supervisor = await makeUser("SUPERVISOR", juarezId);
    const e = await db.employee.findFirstOrThrow({ where: { firstName: "Luis" } });
    const red = redactEmployee(supervisor, e);
    expect("salary" in red).toBe(false);
    expect("address" in red).toBe(false);
    const full = redactEmployee(hr, e);
    expect(full.salary?.toFixed(2)).toBe("9500.00");
  });

  it("la terminación conserva el expediente y suspende la cuenta vinculada", async () => {
    const e = await createEmployee(hr, { ...base(), firstName: "Marta" });
    const u = await makeUser("EMPLOYEE", juarezId, { employeeId: e.id });
    await terminateEmployee(hr2, { id: e.id, terminationDate: "2026-06-30", reason: "Renuncia voluntaria" });
    const emp = await db.employee.findUniqueOrThrow({ where: { id: e.id } });
    expect(emp.status).toBe("TERMINATED");
    expect((await db.user.findUniqueOrThrow({ where: { id: u.user.id } })).status).toBe("SUSPENDED");
  });
});
