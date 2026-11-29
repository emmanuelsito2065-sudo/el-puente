import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser, adminCtx, setThreshold } from "./helpers";
import {
  saveAccount, createTransaction, approveTransaction, rejectTransaction, reverseTransaction, registerPayment, prepareClosing, closePeriod, reopenPeriod,
  saveBudget, saveBudgetLines, decideBudget, reportLines,
} from "@/modules/finance/service";
import { incomeStatement, type Kind, type Group } from "@/lib/finance";
import type { AuthContext } from "@/server/authz";

let juarezId = "";
let finA: AuthContext; // finanzas que registra
let finB: AuthContext; // finanzas que aprueba
let manager: AuthContext; // gerente de Juárez
let accountId = "";
let catIncome = "";
let catExpense = "";
let iva16 = "";
const today = new Date().toISOString().slice(0, 10);

const tx = (over: Record<string, unknown> = {}) => ({
  kind: "EXPENSE" as const, branchId: juarezId, date: today, concept: "Prueba", description: null, settlement: "PAID" as const, dueDate: null, accountId,
  counterAccountId: null, paymentMethod: "TRANSFER" as const, counterpartyName: "Proveedor X", supplierId: null, campaignId: null, hasInvoice: false, invoiceUuid: null,
  responsibleName: null, notes: null, submit: true, isAdjustment: false, adjustsPeriod: null,
  lines: [{ categoryId: catExpense, description: null, amount: "1160.00", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: false }],
  ...over,
});

beforeAll(async () => {
  const { juarez } = await ensureSeed();
  juarezId = juarez.id;
  finA = await makeUser("FINANCE", null);
  finB = await makeUser("FINANCE", null);
  manager = await makeUser("BRANCH_MANAGER", juarezId);
  await setThreshold(await adminCtx(), "5000.00");
  accountId = (await saveAccount(finA, { name: "Banco Juárez", type: "BANK", branchId: juarezId, bankName: "Banco", last4: "1234", openingBalance: "10000.00", openingDate: "2020-01-01" })).id;
  catIncome = (await db.financialCategory.findFirstOrThrow({ where: { kind: "INCOME", statementGroup: "REVENUE" } })).id;
  catExpense = (await db.financialCategory.findFirstOrThrow({ where: { name: "Electricidad" } })).id;
  iva16 = (await db.taxConfiguration.findFirstOrThrow({ where: { name: "IVA 16%" } })).id;
});

describe("movimientos y aprobaciones", () => {
  it("bajo el umbral se aprueba automáticamente y calcula IVA exacto", async () => {
    const r = await createTransaction(finA, tx());
    expect(r.status).toBe("APPROVED");
    const t = await db.financialTransaction.findUniqueOrThrow({ where: { id: r.id }, include: { lines: true } });
    expect(t.subtotal.toFixed(2)).toBe("1000.00");
    expect(t.taxAmount.toFixed(2)).toBe("160.00");
    expect(t.affectsCash).toBe(true);
  });

  it("sobre el umbral queda pendiente y quien lo registró no puede aprobarlo", async () => {
    const r = await createTransaction(finA, tx({ lines: [{ categoryId: catExpense, description: null, amount: "9000.00", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: false }] }));
    expect(r.status).toBe("PENDING_APPROVAL");
    await expect(approveTransaction(finA, r.id)).rejects.toThrow(/conflicto de interés/);
    await approveTransaction(finB, r.id);
    expect((await db.financialTransaction.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("APPROVED");
  });

  it("la base de datos impide la autoaprobación aunque se intente directamente", async () => {
    const r = await createTransaction(finA, tx({ submit: false }));
    await expect(db.financialTransaction.update({ where: { id: r.id }, data: { status: "PENDING_APPROVAL", approvedById: finA.user.id } })).rejects.toThrow();
  });

  it("un movimiento aprobado no puede modificarse ni eliminarse (trigger)", async () => {
    const r = await createTransaction(finA, tx());
    await expect(db.financialTransaction.update({ where: { id: r.id }, data: { total: "1.00", subtotal: "1.00", taxAmount: "0.00" } })).rejects.toThrow(/aprobada/);
    await expect(db.financialTransaction.delete({ where: { id: r.id } })).rejects.toThrow();
    await expect(db.financialTransactionLine.updateMany({ where: { transactionId: r.id }, data: { description: "x" } })).rejects.toThrow();
  });

  it("el rechazo exige motivo", async () => {
    const r = await createTransaction(finA, tx({ lines: [{ categoryId: catExpense, description: null, amount: "7000", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: false }] }));
    await expect(rejectTransaction(finB, r.id)).rejects.toThrow(/motivo/);
    await rejectTransaction(finB, r.id, "Falta comprobante");
    expect((await db.financialTransaction.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("REJECTED");
  });

  it("valida categoría según el tipo y el IVA acreditable con comprobante", async () => {
    await expect(createTransaction(finA, tx({ lines: [{ categoryId: catIncome, description: null, amount: "100", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] }))).rejects.toThrow(/no corresponde/);
    await expect(createTransaction(finA, tx({ lines: [{ categoryId: catExpense, description: null, amount: "116", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: true }] }))).rejects.toThrow(/comprobante/);
    const ok = await createTransaction(finA, tx({ hasInvoice: true, invoiceUuid: "6F9619FF-8B86-D011-B42D-00C04FC964FF", lines: [{ categoryId: catExpense, description: null, amount: "116", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: true }] }));
    expect(ok.status).toBe("APPROVED");
  });

  it("un préstamo recibido no es ingreso y una transferencia no altera resultados", async () => {
    const acc2 = (await saveAccount(finA, { name: "Caja Juárez", type: "CASH", branchId: juarezId, bankName: null, last4: null, openingBalance: "0", openingDate: "2020-01-01" })).id;
    await createTransaction(finA, tx({ kind: "LOAN_RECEIVED", concept: "Préstamo bancario", lines: [{ categoryId: null, description: null, amount: "4000", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] }));
    await createTransaction(finA, tx({ kind: "TRANSFER", concept: "Traspaso", counterAccountId: acc2, lines: [{ categoryId: null, description: null, amount: "300", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] }));
    const lines = await reportLines(finA, new Date("2000-01-01"), new Date("2100-01-01"), juarezId);
    const is = incomeStatement(lines.map((l) => ({ kind: l.transaction.kind as Kind, group: (l.category?.statementGroup ?? null) as Group | null, base: l.base, taxAmount: l.taxAmount, taxCreditable: l.taxCreditable })));
    expect(is.revenue.toFixed(2)).toBe("0.00");
  });
});

describe("reversos", () => {
  it("crea un espejo negativo que neutraliza el efecto y no permite doble reverso", async () => {
    const r = await createTransaction(finA, tx({ kind: "INCOME", concept: "Ingreso a revertir", lines: [{ categoryId: catIncome, description: null, amount: "580", taxConfigurationId: iva16, taxIncluded: true, taxCreditable: false }] }));
    const rev = await reverseTransaction(finA, r.id, "Captura duplicada");
    const t = await db.financialTransaction.findUniqueOrThrow({ where: { id: rev.id } });
    expect(t.total.toFixed(2)).toBe("-580.00");
    expect(t.isReversal).toBe(true);
    await expect(reverseTransaction(finA, r.id, "otra vez")).rejects.toThrow(/ya fue revertido/);
    await expect(reverseTransaction(finA, rev.id, "revertir reverso")).rejects.toThrow();
  });
});

describe("cuentas por pagar", () => {
  it("una compra a crédito genera cuenta por pagar; los pagos son movimientos de efectivo sin efecto en resultados", async () => {
    const r = await createTransaction(finA, tx({ settlement: "CREDIT", dueDate: "2099-12-31", accountId: null, counterpartyName: "Proveedor crédito", lines: [{ categoryId: catExpense, description: null, amount: "2000", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] }));
    const t = await db.financialTransaction.findUniqueOrThrow({ where: { id: r.id }, include: { obligation: true } });
    expect(t.affectsCash).toBe(false);
    expect(t.obligation?.direction).toBe("PAYABLE");
    const oid = t.obligation!.id;
    await expect(registerPayment(finA, { obligationId: oid, date: today, amount: "2500", accountId, paymentMethod: "TRANSFER", notes: null })).rejects.toThrow(/excede/);
    await registerPayment(finA, { obligationId: oid, date: today, amount: "500", accountId, paymentMethod: "TRANSFER", notes: null });
    expect((await db.financialObligation.findUniqueOrThrow({ where: { id: oid } })).status).toBe("PARTIAL");
    await registerPayment(finA, { obligationId: oid, date: today, amount: "1500", accountId, paymentMethod: "TRANSFER", notes: null });
    const o = await db.financialObligation.findUniqueOrThrow({ where: { id: oid }, include: { payments: { include: { transaction: true } } } });
    expect(o.status).toBe("PAID");
    expect(o.payments.every((p) => p.transaction.kind === "PAYABLE_PAYMENT")).toBe(true);
  });
});

describe("cierres mensuales", () => {
  it("un periodo cerrado bloquea nuevos movimientos y la reapertura exige motivo", async () => {
    const past = "2025-01-15";
    await createTransaction(finA, tx({ date: past }));
    const c = await prepareClosing(finA, { branchId: juarezId, year: 2025, month: 1 });
    await closePeriod(finA, c.id, "Cierre de prueba");
    await expect(createTransaction(finA, tx({ date: past }))).rejects.toThrow(/cerrado/);
    await expect(reopenPeriod(finA, c.id, "corto")).rejects.toThrow(/motivo/);
    await reopenPeriod(finA, c.id, "Corrección autorizada por dirección");
    expect((await createTransaction(finA, tx({ date: past }))).status).toBe("APPROVED");
  });

  it("no se cierra con movimientos pendientes de aprobación", async () => {
    await createTransaction(finA, tx({ date: "2025-02-10", lines: [{ categoryId: catExpense, description: null, amount: "9999", taxConfigurationId: null, taxIncluded: true, taxCreditable: false }] }));
    const c = await prepareClosing(finA, { branchId: juarezId, year: 2025, month: 2 });
    await expect(closePeriod(finA, c.id)).rejects.toThrow(/pendientes de aprobación/);
  });
});

describe("presupuestos", () => {
  it("se autoriza por otro usuario y queda bloqueado", async () => {
    const b = await saveBudget(finA, { name: "Presupuesto prueba", year: 2026, branchId: juarezId, departmentId: null, notes: null });
    await saveBudgetLines(finA, { budgetId: b.id, lines: [{ categoryId: catExpense, month: 1, amount: "1500.50" }, { categoryId: catExpense, month: 2, amount: "" }] });
    expect(await db.budgetLine.count({ where: { budgetId: b.id } })).toBe(1);
    await expect(decideBudget(finA, { id: b.id, status: "APPROVED" })).rejects.toThrow(/distinto/);
    await decideBudget(finB, { id: b.id, status: "APPROVED" });
    await expect(saveBudgetLines(finA, { budgetId: b.id, lines: [] })).rejects.toThrow(/autorizado/);
  });
});

describe("aislamiento por sucursal en finanzas", () => {
  it("el gerente de Juárez no registra movimientos en otra sucursal ni corporativos", async () => {
    const { principal } = await ensureSeed();
    await expect(createTransaction(manager, tx({ branchId: principal.id, accountId: null, settlement: "CREDIT", dueDate: "2099-01-01" }))).rejects.toThrow(/permiso/);
    await expect(createTransaction(manager, tx({ branchId: "CORPORATE", accountId: null, settlement: "CREDIT", dueDate: "2099-01-01" }))).rejects.toThrow(/corporativ|organización|permiso/i);
  });
});
