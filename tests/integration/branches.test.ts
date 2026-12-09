import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser, adminCtx } from "./helpers";
import { saveBranch, setBranchStatus, updateOrganization } from "@/modules/organization/service";
import { setSetting, getSetting, resetBranchSetting } from "@/server/services/settings";
import { saveDepartment, savePosition, saveResponsibility } from "@/modules/structure/service";
import { saveShift } from "@/modules/schedules/service";
import { saveChecklistTemplate } from "@/modules/operations/service";
import { saveProcedure, setProcedureStatus, createOverride } from "@/modules/content/service";
import { createEmployee } from "@/modules/hr/service";
import { saveAccount, createTransaction } from "@/modules/finance/service";
import { branchScope, type AuthContext } from "@/server/authz";
import { effectiveRecords } from "@/lib/settings-registry";

let admin: AuthContext;
let juarezId = "";

const newBranch = (code: string, name: string, extra: Record<string, unknown> = {}) => ({
  code, name, address: null, phone: null, email: null, openedAt: null, timezone: null, adminHours: null, managerEmployeeId: null, notes: null,
  templateBranchId: null as string | null, copy: [] as ("SETTINGS" | "STRUCTURE" | "SHIFTS" | "CHECKLISTS" | "PROCEDURES")[], ...extra,
});

beforeAll(async () => {
  const s = await ensureSeed();
  juarezId = s.juarez.id;
  admin = await adminCtx();
});

describe("sucursales ilimitadas", () => {
  it("se pueden crear muchas sucursales además de las iniciales", async () => {
    const before = await db.branch.count();
    for (let i = 1; i <= 5; i++) await saveBranch(admin, newBranch(`NUEVA${i}`, `Sucursal Nueva ${i}`));
    expect(await db.branch.count()).toBe(before + 5);
  });

  it("no permite nombres ni códigos repetidos (sin importar mayúsculas)", async () => {
    await expect(saveBranch(admin, newBranch("OTRO", "sucursal nueva 1"))).rejects.toThrow(/Ya existe una sucursal llamada/);
    await expect(saveBranch(admin, newBranch("nueva1", "Otra distinta"))).rejects.toThrow(/código/);
  });

  it("una sucursal nueva hereda automáticamente lo corporativo sin copiarlo", async () => {
    await setSetting(admin, { key: "finance.approvalThreshold", value: "7777.00", branchId: null });
    const corpShift = await saveShift(admin, { name: "Matutino corporativo", branchId: "CORPORATE", startTime: "08:00", endTime: "16:00", breakMinutes: 30, color: "#2563EB" });
    const b = await saveBranch(admin, newBranch("HEREDA", "Sucursal Hereda"));
    expect(await getSetting(admin.orgId, "finance.approvalThreshold", b.id)).toBe("7777.00");
    const visibleShifts = await db.shift.findMany({ where: { organizationId: admin.orgId, OR: [{ branchId: b.id }, { branchId: null }] } });
    expect(visibleShifts.some((s) => s.id === corpShift.id)).toBe(true);
    expect(await db.shift.count({ where: { branchId: b.id } })).toBe(0); // no se duplicó
  });
});

describe("crear a partir de una sucursal modelo", () => {
  it("copia solo configuración y estructura propias; nunca datos operativos", async () => {
    // Configuración propia de Juárez
    await setSetting(admin, { key: "schedules.minRestHours", value: 12, branchId: juarezId, reason: "Regla de Juárez" });
    const dParent = await saveDepartment(admin, { name: "Operación Juárez", code: "OPJ", description: null, parentId: null, branchId: juarezId });
    const dChild = await saveDepartment(admin, { name: "Cremería Juárez", code: "CRJ", description: null, parentId: dParent.id, branchId: juarezId });
    const boss = await savePosition(admin, { title: "Encargado Juárez", departmentId: dParent.id, reportsToId: null, branchId: juarezId, objective: null, functions: null, requirements: null, indicators: null, authority: null, headcount: 1 });
    const pos = await savePosition(admin, { title: "Auxiliar cremería", departmentId: dChild.id, reportsToId: boss.id, branchId: juarezId, objective: null, functions: null, requirements: null, indicators: null, authority: null, headcount: 2 });
    await saveResponsibility(admin, { positionId: pos.id, description: "Revisar temperaturas", frequency: "DAILY", evidence: "Bitácora" });
    await saveShift(admin, { name: "Vespertino Juárez", branchId: juarezId, startTime: "14:00", endTime: "22:00", breakMinutes: 30, color: "#f47230" });
    await saveChecklistTemplate(admin, { name: "Apertura Juárez", area: "Piso", description: null, branchId: juarezId, frequency: "DAILY", isActive: true, itemsText: "Luces\nRefrigeradores" });
    const own = await saveProcedure(admin, { code: "JZ-001", title: "Recepción Juárez", kind: "PROCEDURE", objective: "Recibir", scope: null, resources: null, evidence: null, expectedResult: null, commonMistakes: null, frequency: "DAILY", branchId: juarezId, departmentId: null, positionId: null, ownerUserId: null, approverUserId: null, stepsText: "Paso 1\nPaso 2", changeNote: null });
    const reviewer = await makeUser("CORPORATE_ADMIN", null);
    const corp = await saveProcedure(admin, { code: "CORP-001", title: "Cierre de caja", kind: "PROCEDURE", objective: "Cerrar", scope: null, resources: null, evidence: null, expectedResult: null, commonMistakes: null, frequency: "DAILY", branchId: "CORPORATE", departmentId: null, positionId: null, ownerUserId: null, approverUserId: null, stepsText: "Contar", changeNote: null });
    await setProcedureStatus(reviewer, { id: corp.id, status: "APPROVED" });
    await createOverride(admin, { baseProcedureId: corp.id, branchId: juarezId, reason: "Juárez cierra más tarde por horario extendido" });

    // Datos operativos de Juárez que NO deben copiarse
    await createEmployee(admin, { firstName: "Solo", lastName: "Juárez", secondLastName: null, employeeNumber: null, birthDate: null, email: null, phone: null, address: null, emergencyContactName: null, emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null, branchId: juarezId, departmentId: null, positionId: null, managerId: null, hireDate: "2026-01-01", employmentType: "FULL_TIME", salary: null, payPeriod: null, scheduleNotes: null, applicationId: null });
    const acc = await saveAccount(admin, { name: "Caja Juárez modelo", type: "CASH", branchId: juarezId, bankName: null, last4: null, openingBalance: "100.00", openingDate: "2020-01-01" });
    const cat = await db.financialCategory.findFirstOrThrow({ where: { name: "Papelería" } });
    await createTransaction(admin, { kind: "EXPENSE", branchId: juarezId, date: new Date().toISOString().slice(0, 10), concept: "Papel", description: null, settlement: "PAID", dueDate: null, accountId: acc.id, counterAccountId: null, paymentMethod: "CASH", counterpartyName: null, supplierId: null, campaignId: null, hasInvoice: false, invoiceUuid: null, responsibleName: null, notes: null, submit: true, isAdjustment: false, adjustsPeriod: null, lines: [{ categoryId: cat.id, description: null, amount: "50", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] });

    const n = await saveBranch(admin, newBranch("CLON", "Sucursal Clon", { templateBranchId: juarezId, copy: ["SETTINGS", "STRUCTURE", "SHIFTS", "CHECKLISTS", "PROCEDURES"] }));

    // Configuración copiada
    expect(await getSetting(admin.orgId, "schedules.minRestHours", n.id)).toBe(12);
    const depts = await db.department.findMany({ where: { branchId: n.id } });
    expect(depts.map((d) => d.name).sort()).toEqual(["Cremería Juárez", "Operación Juárez"]);
    const childCopy = depts.find((d) => d.name === "Cremería Juárez")!;
    expect(childCopy.parentId).toBe(depts.find((d) => d.name === "Operación Juárez")!.id); // jerarquía reasignada a la copia
    const posCopy = await db.position.findFirstOrThrow({ where: { branchId: n.id, title: "Auxiliar cremería" }, include: { responsibilities: true, reportsTo: true } });
    expect(posCopy.reportsTo?.branchId).toBe(n.id);
    expect(posCopy.departmentId).toBe(childCopy.id);
    expect(posCopy.responsibilities).toHaveLength(1);
    expect(await db.shift.count({ where: { branchId: n.id, name: "Vespertino Juárez" } })).toBe(1);
    const list = await db.checklistTemplate.findFirstOrThrow({ where: { branchId: n.id }, include: { items: true } });
    expect(list.items).toHaveLength(2);
    const procs = await db.procedure.findMany({ where: { branchId: n.id } });
    expect(procs).toHaveLength(2);
    expect(procs.every((p) => p.status === "DRAFT")).toBe(true);
    expect(procs.find((p) => p.code === "CORP-001")?.baseProcedureId).toBe(corp.id);
    expect(own.id).not.toBe(procs.find((p) => p.code === "JZ-001")?.id);

    // Mientras la excepción copiada sea borrador, el personal ve el corporativo aprobado
    const approved = await db.procedure.findMany({ where: { organizationId: admin.orgId, status: "APPROVED", OR: [{ branchId: n.id }, { branchId: null }] } });
    const eff = effectiveRecords(approved.map((p) => ({ ...p, baseId: p.baseProcedureId })), n.id);
    expect(eff.find((p) => p.code === "CORP-001")?.inheritance).toBe("CORPORATE");

    // Nada operativo se copió
    expect(await db.employee.count({ where: { branchId: n.id } })).toBe(0);
    expect(await db.financialAccount.count({ where: { branchId: n.id } })).toBe(0);
    expect(await db.financialTransaction.count({ where: { branchId: n.id } })).toBe(0);
    expect(await db.task.count({ where: { branchId: n.id } })).toBe(0);
    expect(await db.document.count({ where: { branchId: n.id } })).toBe(0);
    // La sucursal modelo no se alteró
    expect(await db.department.count({ where: { branchId: juarezId } })).toBe(2);
  });

  it("exige elegir qué copiar si se indica una sucursal modelo", async () => {
    await expect(saveBranch(admin, newBranch("SINCOPIA", "Sucursal Sin Copia", { templateBranchId: juarezId, copy: [] }))).rejects.toThrow(/qué desea copiar/);
  });
});

describe("aislamiento de sucursales nuevas", () => {
  it("un gerente de una sucursal nueva solo ve su sucursal; los de otras no lo ven a él", async () => {
    const a = await saveBranch(admin, newBranch("AISLA", "Sucursal Aislada"));
    const mgrNew = await makeUser("BRANCH_MANAGER", a.id);
    const mgrJuarez = await makeUser("BRANCH_MANAGER", juarezId);
    await createEmployee(admin, { firstName: "Empleado", lastName: "Aislado", secondLastName: null, employeeNumber: null, birthDate: null, email: null, phone: null, address: null, emergencyContactName: null, emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null, branchId: a.id, departmentId: null, positionId: null, managerId: null, hireDate: "2026-01-01", employmentType: "FULL_TIME", salary: null, payPeriod: null, scheduleNotes: null, applicationId: null });
    const seenByNew = await db.employee.findMany({ where: { organizationId: admin.orgId, ...branchScope(mgrNew, "hr:view") } });
    const seenByJuarez = await db.employee.findMany({ where: { organizationId: admin.orgId, ...branchScope(mgrJuarez, "hr:view") } });
    expect(seenByNew.every((e) => e.branchId === a.id)).toBe(true);
    expect(seenByNew.length).toBeGreaterThan(0);
    expect(seenByJuarez.some((e) => e.branchId === a.id)).toBe(false);
    await expect(createEmployee(mgrJuarez, { firstName: "X", lastName: "Y", secondLastName: null, employeeNumber: null, birthDate: null, email: null, phone: null, address: null, emergencyContactName: null, emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null, branchId: a.id, departmentId: null, positionId: null, managerId: null, hireDate: "2026-01-01", employmentType: "FULL_TIME", salary: null, payPeriod: null, scheduleNotes: null, applicationId: null })).rejects.toThrow(/permiso/);
  });

  it("una sucursal suspendida conserva su información y puede reactivarse", async () => {
    const s = await saveBranch(admin, newBranch("SUSP", "Sucursal Suspendible"));
    await setBranchStatus(admin, { id: s.id, status: "SUSPENDED", reason: "Remodelación" });
    expect((await db.branch.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("SUSPENDED");
    await setBranchStatus(admin, { id: s.id, status: "ACTIVE" });
    expect((await db.branch.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("ACTIVE");
  });
});

describe("zona horaria y horario: una sola fuente de verdad", () => {
  it("lo capturado en la ficha de la sucursal es lo que usa el sistema, y viceversa", async () => {
    const b = await saveBranch(admin, newBranch("TZ", "Sucursal Tijuana", { timezone: "America/Tijuana", adminHours: "L-V 9 a 18" }));
    expect(await getSetting(admin.orgId, "general.timezone", b.id)).toBe("America/Tijuana");
    expect(await getSetting(admin.orgId, "general.adminHours", b.id)).toBe("L-V 9 a 18");
    // Cambio desde Parámetros se refleja en la ficha
    await setSetting(admin, { key: "general.timezone", value: "America/Hermosillo", branchId: b.id });
    expect((await db.branch.findUniqueOrThrow({ where: { id: b.id } })).timezone).toBe("America/Hermosillo");
    // Volver a heredar limpia la ficha
    await resetBranchSetting(admin, { key: "general.timezone", branchId: b.id });
    expect((await db.branch.findUniqueOrThrow({ where: { id: b.id } })).timezone).toBeNull();
    // Vaciar en la ficha elimina la excepción
    const cur = await db.branch.findUniqueOrThrow({ where: { id: b.id } });
    await saveBranch(admin, { ...newBranch(cur.code, cur.name), id: b.id, adminHours: null });
    expect(await db.setting.count({ where: { scopeKey: b.id, key: "general.adminHours" } })).toBe(0);
  });

  it("la zona horaria de la empresa es el valor corporativo que heredan las sucursales", async () => {
    const org = await db.organization.findFirstOrThrow();
    await updateOrganization(admin, { name: org.name, legalName: null, rfc: null, taxRegime: null, address: null, phone: null, email: null, website: null, timezone: "America/Mexico_City", adminHours: null });
    const b = await saveBranch(admin, newBranch("CDMX", "Sucursal Hereda Zona"));
    expect(await getSetting(admin.orgId, "general.timezone", b.id)).toBe("America/Mexico_City");
    await updateOrganization(admin, { name: org.name, legalName: null, rfc: null, taxRegime: null, address: null, phone: null, email: null, website: null, timezone: "America/Mazatlan", adminHours: null });
  });
});
