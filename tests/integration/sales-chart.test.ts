import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser } from "./helpers";
import { saveAccount, createTransaction, reverseTransaction } from "@/modules/finance/service";
import { salesChart, SALES_CATEGORY_NAMES } from "@/modules/dashboard/sales";
import { normalizeSalesRange } from "@/lib/sales-series";
import type { AuthContext } from "@/server/authz";

let fin: AuthContext;
let juarezId = "", principalId = "";
const acc: Record<string, string> = {};
let catSales = "", catWholesale = "", catOther = "";

const sale = (branchId: string, date: string, amount: string, categoryId = catSales, submit = true) => ({
  kind: "INCOME" as const, branchId, date, concept: "Venta del día", description: null, settlement: "PAID" as const, dueDate: null, accountId: acc[branchId]!,
  counterAccountId: null, paymentMethod: "CASH" as const, counterpartyName: null, supplierId: null, campaignId: null, hasInvoice: false, invoiceUuid: null,
  responsibleName: null, notes: null, submit, isAdjustment: false, adjustsPeriod: null,
  lines: [{ categoryId, description: null, amount, taxConfigurationId: null, taxIncluded: true, taxCreditable: false }],
});
const range = (from: string, to: string, group: string) => normalizeSalesRange({ from, to, group }, "2026-12-05");

beforeAll(async () => {
  const s = await ensureSeed();
  juarezId = s.juarez.id; principalId = s.principal.id;
  fin = await makeUser("FINANCE", null);
  for (const [id, n] of [[juarezId, "Caja ventas Juárez"], [principalId, "Caja ventas Principal"]] as const) {
    acc[id] = (await saveAccount(fin, { name: n, type: "CASH", branchId: id, bankName: null, last4: null, openingBalance: "0", openingDate: "2026-01-01" })).id;
  }
  catSales = (await db.financialCategory.findFirstOrThrow({ where: { name: SALES_CATEGORY_NAMES[0] } })).id;
  catWholesale = (await db.financialCategory.findFirstOrThrow({ where: { name: SALES_CATEGORY_NAMES[1] } })).id;
  catOther = (await db.financialCategory.findFirstOrThrow({ where: { kind: "INCOME", name: { notIn: SALES_CATEGORY_NAMES } } })).id;

  await createTransaction(fin, sale(juarezId, "2026-06-01", "1000.00"));
  await createTransaction(fin, sale(juarezId, "2026-06-01", "250.50", catWholesale));
  await createTransaction(fin, sale(juarezId, "2026-06-03", "400.00"));
  await createTransaction(fin, sale(juarezId, "2026-06-03", "999.00", catOther)); // otro ingreso: no es venta
  await createTransaction(fin, sale(juarezId, "2026-06-04", "777.00", catSales, false)); // borrador: no cuenta
  await createTransaction(fin, sale(principalId, "2026-06-01", "500.00"));
});

describe("gráfica de ventas del panel", () => {
  it("solo suma ventas reales aprobadas (sin borradores ni otros ingresos)", async () => {
    const r = await salesChart({ ...fin, activeBranchId: juarezId }, range("2026-06-01", "2026-06-04", "day"));
    expect(r!.buckets.map((b) => b.total)).toEqual(["1250.50", "0.00", "400.00", "0.00"]);
    expect(r!.total).toBe("1650.50");
  });

  it("nunca mezcla sucursales: cada sucursal ve solo lo suyo; la vista consolidada suma todo", async () => {
    const juarez = await salesChart({ ...fin, activeBranchId: juarezId }, range("2026-06-01", "2026-06-30", "month"));
    const principal = await salesChart({ ...fin, activeBranchId: principalId }, range("2026-06-01", "2026-06-30", "month"));
    const all = await salesChart({ ...fin, activeBranchId: null }, range("2026-06-01", "2026-06-30", "month"));
    expect(juarez!.total).toBe("1650.50");
    expect(principal!.total).toBe("500.00");
    expect(all!.total).toBe("2150.50");
  });

  it("un gerente de Juárez nunca ve las ventas de otra sucursal, ni forzando el selector", async () => {
    const mgr = await makeUser("BRANCH_MANAGER", juarezId);
    const own = await salesChart({ ...mgr, activeBranchId: juarezId }, range("2026-06-01", "2026-06-30", "week"));
    expect(own!.total).toBe("1650.50");
    const forced = await salesChart({ ...mgr, activeBranchId: principalId }, range("2026-06-01", "2026-06-30", "week"));
    expect(forced!.total).toBe("0.00");
    const consolidated = await salesChart({ ...mgr, activeBranchId: null }, range("2026-06-01", "2026-06-30", "week"));
    expect(consolidated!.total).toBe("1650.50");
  });

  it("una venta revertida se anula el mismo día del reverso (igual que en los reportes de Finanzas)", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const dup = await createTransaction(fin, sale(juarezId, today, "300.00"));
    await reverseTransaction(fin, dup.id, "Captura duplicada");
    const r = await salesChart({ ...fin, activeBranchId: juarezId }, normalizeSalesRange({ from: today, to: today, group: "day" }, today));
    expect(r!.total).toBe("0.00");
  });

  it("periodo sin ventas: sin datos (la pantalla muestra «Sin ventas registradas en este periodo»)", async () => {
    const r = await salesChart({ ...fin, activeBranchId: juarezId }, range("2027-01-01", "2027-01-31", "day"));
    expect(r!.hasData).toBe(false);
  });

  it("quien no tiene permiso de finanzas no recibe datos de ventas", async () => {
    const emp = await makeUser("EMPLOYEE", juarezId);
    expect(await salesChart({ ...emp, activeBranchId: juarezId }, range("2026-06-01", "2026-06-30", "day"))).toBeNull();
  });
});
