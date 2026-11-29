import { describe, it, expect } from "vitest";
import { can, branchScope, scopesFor, canRead, ORG, type AuthContext } from "@/server/authz";
import { DEFAULT_ROLES, ALL_PERMISSIONS, permissionCatalog } from "@/lib/permissions";

function ctx(grants: Record<string, string[]>, active: string | null = null): AuthContext {
  return {
    user: { id: "u", name: "U", email: "u@x", organizationId: "o", employeeId: null, mustChangePassword: false },
    orgId: "o",
    grants: new Map(Object.entries(grants).map(([k, v]) => [k, new Set(v)])),
    roleKeys: [],
    activeBranchId: active,
  };
}

describe("autorización por permiso y sucursal", () => {
  const manager = ctx({ "finance:view": ["A"], "procedures:view": ["A"] });
  const director = ctx({ "finance:view": [ORG] });

  it("un gerente no accede a otra sucursal ni a registros corporativos", () => {
    expect(can(manager, "finance:view", "A")).toBe(true);
    expect(can(manager, "finance:view", "B")).toBe(false);
    expect(can(manager, "finance:view", null)).toBe(false);
    expect(can(manager, "finance:approve", "A")).toBe(false);
  });
  it("el ámbito organizacional cubre todas las sucursales y lo corporativo", () => {
    expect(can(director, "finance:view", "B")).toBe(true);
    expect(can(director, "finance:view", null)).toBe(true);
    expect(scopesFor(director, "finance:view")).toBe(ORG);
  });
  it("contenido corporativo heredable es visible para sucursales solo si se indica", () => {
    expect(canRead(manager, "procedures:view", null, true)).toBe(true);
    expect(canRead(manager, "procedures:view", null, false)).toBe(false);
  });
  it("filtros de listado no filtran datos ajenos", () => {
    expect(branchScope(manager, "finance:view")).toEqual({ branchId: { in: ["A"] } });
    expect(branchScope(manager, "procedures:view", { corporateVisible: true })).toEqual({ OR: [{ branchId: { in: ["A"] } }, { branchId: null }] });
    expect(branchScope(director, "finance:view")).toEqual({});
    // Selector de sucursal hacia una sucursal no autorizada => nada
    expect(branchScope(ctx({ "finance:view": ["A"] }, "B"), "finance:view")).toEqual({ branchId: "__none__" });
    expect(branchScope(ctx({ "finance:view": [ORG] }, "B"), "finance:view")).toEqual({ branchId: "B" });
    // Sin el permiso => nada
    expect(branchScope(manager, "hr:view")).toEqual({ branchId: "__none__" });
  });
});

describe("catálogo y roles iniciales", () => {
  it("las claves de permisos son únicas", () => {
    const keys = permissionCatalog().map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("los roles solo usan permisos del catálogo", () => {
    for (const r of DEFAULT_ROLES) for (const p of r.permissions) expect(ALL_PERMISSIONS).toContain(p);
  });
  it("el empleado solo consulta su propia información", () => {
    const emp = DEFAULT_ROLES.find((r) => r.key === "EMPLOYEE")!;
    expect(emp.permissions).toContain("hr:view_own");
    expect(emp.permissions).not.toContain("hr:view");
    expect(emp.permissions.some((p) => p.startsWith("finance:"))).toBe(false);
  });
  it("solo el superadministrador administra respaldos y la configuración técnica completa", () => {
    for (const r of DEFAULT_ROLES.filter((x) => x.key !== "SUPERADMIN")) expect(r.permissions).not.toContain("backups:manage");
  });
  it("el gerente de sucursal no aprueba ni cierra finanzas", () => {
    const m = DEFAULT_ROLES.find((r) => r.key === "BRANCH_MANAGER")!;
    expect(m.permissions).not.toContain("finance:approve");
    expect(m.permissions).not.toContain("finance:close");
  });
});
