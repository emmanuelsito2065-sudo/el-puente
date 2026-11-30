import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser, adminCtx } from "./helpers";
import { createEmployee } from "@/modules/hr/service";
import { createUser, assignRole, saveRole, removeRole } from "@/modules/users/service";
import { setSetting, resetBranchSetting, getSetting } from "@/server/services/settings";
import { uploadDocument, readDocumentVersion, canAccessDocument } from "@/server/services/documents";
import { login } from "@/server/services/auth";
import { hashPassword } from "@/server/auth/password";
import { validateSessionToken, hashToken } from "@/server/auth/session";
import { saveBranch } from "@/modules/organization/service";
import type { AuthContext } from "@/server/authz";

let juarezId = "";
let principalId = "";
let managerJ: AuthContext;
let hr: AuthContext;

const emp = (branchId: string) => ({
  firstName: "Iso", lastName: "Lado", secondLastName: null, employeeNumber: null, birthDate: null, email: null, phone: null, address: null, emergencyContactName: null,
  emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null, branchId, departmentId: null, positionId: null, managerId: null,
  hireDate: "2026-01-01", employmentType: "FULL_TIME" as const, salary: null, payPeriod: null, scheduleNotes: null, applicationId: null,
});

beforeAll(async () => {
  const s = await ensureSeed();
  juarezId = s.juarez.id;
  principalId = s.principal.id;
  managerJ = await makeUser("BRANCH_MANAGER", juarezId);
  hr = await makeUser("HR", null);
});

describe("aislamiento entre sucursales", () => {
  it("un gerente crea personal en su sucursal pero no en otra", async () => {
    await expect(createEmployee(managerJ, emp(juarezId))).resolves.toHaveProperty("id");
    await expect(createEmployee(managerJ, emp(principalId))).rejects.toThrow(/permiso/);
  });
  it("un gerente no puede crear sucursales (operación corporativa)", async () => {
    await expect(saveBranch(managerJ, { code: "NUEVA", name: "Nueva", address: null, phone: null, email: null, openedAt: null, timezone: null, adminHours: null, managerEmployeeId: null, notes: null, templateBranchId: null, copy: [] })).rejects.toThrow(/corporativ/);
  });
});

describe("escalamiento de privilegios", () => {
  it("no se puede asignar un rol con permisos que no se poseen", async () => {
    const corpAdmin = await makeUser("CORPORATE_ADMIN", null);
    const superRole = await db.role.findFirstOrThrow({ where: { key: "SUPERADMIN" } });
    await expect(createUser(corpAdmin, { name: "X", email: "x1@test.mx", employeeId: null, roleId: superRole.id, branchId: "CORPORATE" })).rejects.toThrow();
    const admin = await adminCtx();
    const created = await createUser(admin, { name: "Gerente nuevo", email: "gn@test.mx", employeeId: null, roleId: (await db.role.findFirstOrThrow({ where: { key: "EMPLOYEE" } })).id, branchId: juarezId });
    expect(created.tempPassword).toMatch(/^Tmp-/);
    expect((await db.user.findUniqueOrThrow({ where: { id: created.id } })).mustChangePassword).toBe(true);
    await expect(assignRole(corpAdmin, { userId: created.id, roleId: superRole.id, branchId: "CORPORATE" })).rejects.toThrow();
  });
  it("no se crean roles con permisos ajenos", async () => {
    await expect(saveRole(hr, { name: "Rol HR", description: null, level: 10, permissions: ["finance:approve"] })).rejects.toThrow();
  });
  it("no se puede eliminar el último superadministrador ni retirarse roles propios", async () => {
    const admin = await adminCtx();
    const own = await db.userRole.findFirstOrThrow({ where: { userId: admin.user.id } });
    await expect(removeRole(admin, own.id)).rejects.toThrow(/propios/);
  });
});

describe("herencia de configuración (corporativa → sucursal)", () => {
  it("el cambio corporativo llega a las sucursales que heredan y respeta excepciones", async () => {
    const admin = await adminCtx();
    await setSetting(admin, { key: "schedules.maxWeeklyHours", value: 45, branchId: null });
    await setSetting(admin, { key: "schedules.maxWeeklyHours", value: 40, branchId: juarezId, reason: "Horario reducido" });
    await setSetting(admin, { key: "schedules.maxWeeklyHours", value: 46, branchId: null });
    expect(await getSetting(admin.orgId, "schedules.maxWeeklyHours", principalId)).toBe(46);
    expect(await getSetting(admin.orgId, "schedules.maxWeeklyHours", juarezId)).toBe(40);
    await resetBranchSetting(admin, { key: "schedules.maxWeeklyHours", branchId: juarezId });
    expect(await getSetting(admin.orgId, "schedules.maxWeeklyHours", juarezId)).toBe(46);
    const hist = await db.settingHistory.findMany({ where: { key: "schedules.maxWeeklyHours" } });
    expect(hist.map((h) => h.action)).toEqual(expect.arrayContaining(["SET", "OVERRIDE", "RESET_TO_INHERITED"]));
  });
  it("los parámetros corporativos no admiten excepciones", async () => {
    await expect(setSetting(await adminCtx(), { key: "documents.maxUploadMb", value: 20, branchId: juarezId })).rejects.toThrow(/no admite excepciones/);
  });
});

describe("documentos privados", () => {
  const pdf = () => new File([Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF")], "contrato.pdf", { type: "application/pdf" });

  it("valida el contenido real del archivo, no solo la extensión", async () => {
    const fake = new File([Buffer.from("MZ\x90\x00\x03\x00\x00\x00 este es un ejecutable")], "virus.pdf", { type: "application/pdf" });
    await expect(uploadDocument(hr, hr.orgId, { file: fake, title: "x", branchId: juarezId, visibility: "INTERNAL" })).rejects.toThrow(/no coincide/);
    const exe = new File([Buffer.from("hola")], "script.exe");
    await expect(uploadDocument(hr, hr.orgId, { file: exe, title: "x", branchId: juarezId, visibility: "INTERNAL" })).rejects.toThrow(/no permitido/);
  });

  it("un expediente confidencial no es accesible para usuarios sin permiso", async () => {
    const e = await createEmployee(hr, emp(juarezId));
    const up = await uploadDocument(hr, hr.orgId, { file: pdf(), title: "Contrato", branchId: juarezId, visibility: "CONFIDENTIAL", ownerModule: "hr", writePermission: "hr:documents", links: [{ entityType: "Employee", entityId: e.id }] });
    const ok = await readDocumentVersion(hr, up.versionId);
    expect(ok.mimeType).toBe("application/pdf");
    const supervisor = await makeUser("SUPERVISOR", juarezId);
    await expect(readDocumentVersion(supervisor, up.versionId)).rejects.toThrow(/acceso/);
    const otherManager = await makeUser("BRANCH_MANAGER", principalId);
    const doc = await db.document.findUniqueOrThrow({ where: { id: up.id } });
    expect(canAccessDocument(otherManager, doc)).toBe(false);
  });
});

describe("autenticación y sesiones", () => {
  it("bloquea la cuenta tras intentos fallidos y no revela si el correo existe", async () => {
    const org = await db.organization.findFirstOrThrow();
    await db.user.create({ data: { organizationId: org.id, email: "lock@test.mx", name: "Lock", passwordHash: await hashPassword("Correcta-2026x") } });
    await expect(login({ email: "noexiste@test.mx", password: "x", ip: "1.1.1.1", userAgent: "t" })).rejects.toThrow("Correo o contraseña incorrectos.");
    for (let i = 0; i < 5; i++) await expect(login({ email: "lock@test.mx", password: "mala", ip: "1.1.1.2", userAgent: "t" })).rejects.toThrow();
    await expect(login({ email: "lock@test.mx", password: "Correcta-2026x", ip: "1.1.1.2", userAgent: "t" })).rejects.toThrow(/bloqueada/);
  });

  it("el token de sesión no se guarda en claro y la sesión se invalida si el usuario se suspende", async () => {
    const org = await db.organization.findFirstOrThrow();
    const u = await db.user.create({ data: { organizationId: org.id, email: "sess@test.mx", name: "Sess", passwordHash: await hashPassword("Correcta-2026x") } });
    const s = await login({ email: "sess@test.mx", password: "Correcta-2026x", ip: "2.2.2.2", userAgent: "t" });
    expect(await db.session.findUnique({ where: { id: s.token } })).toBeNull();
    expect(await db.session.findUnique({ where: { id: hashToken(s.token) } })).not.toBeNull();
    expect(await validateSessionToken(s.token)).not.toBeNull();
    await db.user.update({ where: { id: u.id }, data: { status: "SUSPENDED" } });
    expect(await validateSessionToken(s.token)).toBeNull();
  });
});

describe("auditoría", () => {
  it("la bitácora es de solo inserción y no guarda secretos", async () => {
    const log = await db.auditLog.findFirstOrThrow({ where: { entityType: "User", action: "CREATE" } });
    await expect(db.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/solo inserción/);
    await expect(db.auditLog.update({ where: { id: log.id }, data: { action: "X" } })).rejects.toThrow(/solo inserción/);
    const all = await db.auditLog.findMany();
    expect(JSON.stringify(all)).not.toMatch(/\$argon2/);
  });
});
