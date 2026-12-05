import { db } from "@/server/db";
import type { AuthContext } from "@/server/authz";
import { branchOptions } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { clampSystemYear } from "@/lib/dates";

/** Catálogos para el formulario de movimientos (solo datos necesarios y serializables). */
export async function financeFormData(ctx: AuthContext) {
  const [branches, accounts, cats, taxes, suppliers, campaigns, defaultTaxName] = await Promise.all([
    branchOptions(ctx, "finance:create", { includeCorporate: true }),
    db.financialAccount.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, orderBy: { name: "asc" } }),
    db.financialCategory.findMany({ where: { organizationId: ctx.orgId, isActive: true }, orderBy: { name: "asc" } }),
    db.taxConfiguration.findMany({ where: { organizationId: ctx.orgId, isActive: true }, orderBy: { name: "asc" } }),
    db.supplier.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.campaign.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, status: { in: ["PLANNED", "ACTIVE"] } }, select: { id: true, name: true } }),
    getSetting(ctx.orgId, "finance.defaultTaxConfigurationName", ctx.activeBranchId),
  ]);
  return {
    branches,
    accounts: accounts.map((a) => ({ value: a.id, label: `${a.name}${a.last4 ? ` ••${a.last4}` : ""}`, branchId: a.branchId })),
    incomeCategories: cats.filter((c) => c.kind === "INCOME").map((c) => ({ value: c.id, label: c.name })),
    expenseCategories: cats.filter((c) => c.kind === "EXPENSE").map((c) => ({ value: c.id, label: c.name })),
    taxes: taxes.map((t) => ({ id: t.id, name: t.name, treatment: t.treatment, rate: t.rate.toString() })),
    suppliers: suppliers.map((s) => ({ value: s.id, label: s.name })),
    campaigns: campaigns.map((c) => ({ value: c.id, label: c.name })),
    defaultTaxId: taxes.find((t) => t.name === defaultTaxName)?.id ?? taxes.find((t) => t.isDefault)?.id,
  };
}

export function periodFromParams(sp: Record<string, string | undefined>) {
  const now = new Date();
  const year = clampSystemYear(Number(sp.anio) || now.getUTCFullYear());
  const month = sp.mes === "todos" ? null : Number(sp.mes) || now.getUTCMonth() + 1;
  return { year, month };
}
