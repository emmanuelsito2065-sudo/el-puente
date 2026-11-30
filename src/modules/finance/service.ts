/**
 * Módulo financiero y administrativo (no sustituye la contabilidad oficial).
 * - Importes con Decimal exacto; redondeo por partida ROUND_HALF_UP.
 * - Aprobación por usuario distinto al que registra (también forzado en BD).
 * - Transacciones aprobadas inmutables (trigger en BD): las correcciones son reversos o ajustes.
 * - Periodos cerrados bloqueados: no se registran movimientos con fecha dentro de ellos.
 */
import type { z } from "zod";
import type { Prisma, TransactionKind } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, authorize, can, scopesFor, ORG } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { getSetting } from "@/server/services/settings";
import { notify, usersWithPermission } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { computeTaxLine, dec, toMoneyString, totalsOf, sum, formatMXN } from "@/lib/money";
import { parseDateOnly, monthRange, periodKey } from "@/lib/dates";
import { obligationStatus } from "@/lib/finance";
import type {
  accountSchema, categorySchema, taxConfigSchema, transactionSchema, obligationSchema, paymentSchema, budgetSchema, budgetLinesSchema,
  budgetDecisionSchema, closingSchema, cancelObligationSchema,
} from "./schemas";

// ------------------------------------------------------------------ Catálogos

export async function saveAccount(ctx: AuthContext, input: z.infer<typeof accountSchema>) {
  const branchId = parseBranchField(input.branchId);
  authorize(ctx, "finance:manage", branchId);
  const data = { name: input.name, type: input.type, branchId, bankName: input.bankName, last4: input.last4, openingBalance: input.openingBalance, openingDate: parseDateOnly(input.openingDate) };
  return db.$transaction(async (tx) => {
    if (input.id) {
      const used = await tx.financialTransaction.count({ where: { OR: [{ accountId: input.id }, { counterAccountId: input.id }] } });
      const prev = await tx.financialAccount.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
      if (!prev) throw new NotFoundError();
      authorize(ctx, "finance:manage", prev.branchId);
      if (used && (!dec(prev.openingBalance).eq(dec(input.openingBalance)) || prev.branchId !== branchId)) throw new AppError("La cuenta ya tiene movimientos: el saldo inicial y el ámbito no pueden cambiarse.");
    }
    const a = input.id ? await tx.financialAccount.update({ where: { id: input.id }, data }) : await tx.financialAccount.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "FinancialAccount", entityId: a.id, branchId, after: data }, tx);
    return { id: a.id };
  });
}

export async function saveCategory(ctx: AuthContext, input: z.infer<typeof categorySchema>) {
  authorize(ctx, "finance:manage", null, "Las categorías financieras son configuración corporativa.");
  return db.$transaction(async (tx) => {
    if (input.id) {
      const prev = await tx.financialCategory.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
      if (!prev) throw new NotFoundError();
      const used = await tx.financialTransactionLine.count({ where: { categoryId: prev.id } });
      if (used && (prev.kind !== input.kind || prev.statementGroup !== input.statementGroup)) {
        throw new AppError("La categoría tiene movimientos: no puede cambiar su tipo ni su clasificación. Cree una nueva categoría y desactive esta.");
      }
    }
    const data = { name: input.name, kind: input.kind, statementGroup: input.statementGroup, code: input.code, parentId: input.parentId, isActive: input.isActive };
    const c = input.id ? await tx.financialCategory.update({ where: { id: input.id }, data }) : await tx.financialCategory.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "FinancialCategory", entityId: c.id, after: data }, tx);
    return { id: c.id };
  });
}

export async function saveTaxConfig(ctx: AuthContext, input: z.infer<typeof taxConfigSchema>) {
  authorize(ctx, "finance:manage", null);
  const rate = input.treatment === "TAXED" ? dec(input.ratePct).div(100).toFixed(4) : "0";
  if (input.treatment === "TAXED" && dec(rate).isZero()) throw new AppError("Un tratamiento gravado requiere una tasa mayor a 0. Use «Tasa 0%» para operaciones a tasa cero.");
  return db.$transaction(async (tx) => {
    if (input.id) {
      const used = await tx.financialTransactionLine.count({ where: { taxConfigurationId: input.id } });
      const prev = await tx.taxConfiguration.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
      if (!prev) throw new NotFoundError();
      if (used && (!dec(prev.rate).eq(dec(rate)) || prev.treatment !== input.treatment)) throw new AppError("Esta configuración ya se usó en movimientos: cree una nueva en lugar de cambiar su tasa.");
    }
    const data = { name: input.name, treatment: input.treatment, rate, isActive: input.isActive, notes: input.notes };
    const t = input.id ? await tx.taxConfiguration.update({ where: { id: input.id }, data }) : await tx.taxConfiguration.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "TaxConfiguration", entityId: t.id, after: data }, tx);
    return { id: t.id };
  });
}

// ------------------------------------------------------------------ Periodos

export async function isPeriodClosed(orgId: string, branchId: string | null, date: Date, tx: Tx = db) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const c = await tx.monthlyClosing.findFirst({ where: { organizationId: orgId, year: y, month: m, status: "CLOSED", scopeKey: { in: ["ORG", ...(branchId ? [branchId] : [])] } } });
  return !!c;
}

async function assertPeriodOpen(orgId: string, branchId: string | null, date: Date, tx: Tx = db) {
  if (await isPeriodClosed(orgId, branchId, date, tx)) {
    throw new AppError(`El periodo ${periodKey(date)} está cerrado. Registre un ajuste documentado en un periodo abierto (indicando el periodo que corrige).`);
  }
}

// ------------------------------------------------------------------ Transacciones

type TxInput = z.infer<typeof transactionSchema>;

async function buildTransaction(ctx: AuthContext, input: TxInput) {
  const branchId = parseBranchField(input.branchId);
  if (branchId) {
    const b = await db.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId } });
    if (!b) throw new AppError("Sucursal inválida.");
  }
  const date = parseDateOnly(input.date);
  const isPL = input.kind === "INCOME" || input.kind === "EXPENSE";
  const settlement = isPL ? input.settlement : "PAID";
  const affectsCash = settlement === "PAID";
  if (input.isAdjustment && !input.adjustsPeriod) throw new AppError("Indique el periodo (AAAA-MM) que corrige el ajuste.");

  // Cuentas
  if (affectsCash && !input.accountId) throw new AppError("Seleccione la cuenta de dinero afectada.", 400, { accountId: ["Requerida"] });
  for (const accId of [input.accountId, input.counterAccountId].filter(Boolean) as string[]) {
    const acc = await db.financialAccount.findFirst({ where: { id: accId, organizationId: ctx.orgId, archivedAt: null } });
    if (!acc) throw new AppError("Cuenta inválida.");
    if (acc.branchId && acc.branchId !== branchId) throw new AppError(`La cuenta «${acc.name}» pertenece a otra sucursal.`);
  }
  if (input.kind === "TRANSFER") {
    if (!input.counterAccountId || input.counterAccountId === input.accountId) throw new AppError("Una transferencia requiere cuenta de origen y una cuenta destino distinta.", 400, { counterAccountId: ["Requerida"] });
  }
  if (settlement === "CREDIT" && !input.dueDate) throw new AppError("Indique la fecha de vencimiento de la operación a crédito.", 400, { dueDate: ["Requerida"] });
  if (settlement === "CREDIT" && !input.counterpartyName && !input.supplierId) throw new AppError("Indique la contraparte de la operación a crédito.", 400, { counterpartyName: ["Requerida"] });

  // Partidas
  const requireInvoice = await getSetting(ctx.orgId, "finance.requireInvoiceForCreditableTax");
  const cats = await db.financialCategory.findMany({ where: { organizationId: ctx.orgId, id: { in: input.lines.map((l) => l.categoryId).filter(Boolean) as string[] } } });
  const taxes = await db.taxConfiguration.findMany({ where: { organizationId: ctx.orgId, id: { in: input.lines.map((l) => l.taxConfigurationId).filter(Boolean) as string[] } } });
  const lines = input.lines.map((l, i) => {
    if (dec(l.amount).lte(0)) throw new AppError(`Partida ${i + 1}: el importe debe ser mayor a cero.`);
    let categoryId: string | null = null;
    if (isPL) {
      const c = cats.find((x) => x.id === l.categoryId);
      if (!c) throw new AppError(`Partida ${i + 1}: seleccione una categoría.`);
      if (c.kind !== input.kind) throw new AppError(`Partida ${i + 1}: la categoría «${c.name}» no corresponde a un ${input.kind === "INCOME" ? "ingreso" : "gasto"}.`);
      if (!c.isActive) throw new AppError(`Partida ${i + 1}: la categoría «${c.name}» está desactivada.`);
      categoryId = c.id;
    }
    const t = taxes.find((x) => x.id === l.taxConfigurationId);
    const treatment = isPL && t ? t.treatment : "NOT_SUBJECT";
    const rate = isPL && t ? t.rate.toString() : "0";
    const r = computeTaxLine({ amount: l.amount, taxIncluded: l.taxIncluded, treatment, rate });
    const creditable = input.kind === "EXPENSE" && l.taxCreditable && r.taxAmount.gt(0);
    if (creditable && requireInvoice && !(input.hasInvoice && input.invoiceUuid)) throw new AppError(`Partida ${i + 1}: el IVA acreditable requiere comprobante fiscal (UUID del CFDI).`);
    return {
      categoryId, description: l.description, taxConfigurationId: isPL && t ? t.id : null, taxTreatment: treatment, taxRate: rate, taxIncluded: l.taxIncluded, taxCreditable: creditable,
      base: toMoneyString(r.base), taxAmount: toMoneyString(r.taxAmount), total: toMoneyString(r.total), _r: r,
    };
  });
  if (!isPL && lines.length !== 1) throw new AppError("Este tipo de movimiento admite una sola partida.");
  const totals = totalsOf(lines.map((l) => l._r));
  if (input.supplierId && !(await db.supplier.findFirst({ where: { id: input.supplierId, organizationId: ctx.orgId } }))) throw new AppError("Proveedor inválido.");
  if (input.campaignId && !(await db.campaign.findFirst({ where: { id: input.campaignId, organizationId: ctx.orgId } }))) throw new AppError("Campaña inválida.");

  return {
    branchId, date, settlement, affectsCash, totals,
    data: {
      kind: input.kind as TransactionKind, branchId, date, concept: input.concept, description: input.description, settlement, affectsCash,
      dueDate: settlement === "CREDIT" && input.dueDate ? parseDateOnly(input.dueDate) : null,
      accountId: affectsCash ? input.accountId : null, counterAccountId: input.kind === "TRANSFER" ? input.counterAccountId : null,
      paymentMethod: affectsCash ? input.paymentMethod ?? null : null, counterpartyName: input.counterpartyName, supplierId: input.supplierId, campaignId: input.campaignId,
      subtotal: toMoneyString(totals.subtotal), taxAmount: toMoneyString(totals.taxAmount), total: toMoneyString(totals.total),
      hasInvoice: input.hasInvoice, invoiceUuid: input.invoiceUuid, responsibleName: input.responsibleName, notes: input.notes,
      isAdjustment: !!input.isAdjustment, adjustsPeriod: input.isAdjustment ? input.adjustsPeriod ?? null : null,
    },
    lines: lines.map(({ _r, ...l }) => l),
  };
}

async function needsApproval(orgId: string, branchId: string | null, total: string) {
  const threshold = await getSetting(orgId, "finance.approvalThreshold", branchId);
  return dec(total).gte(dec(threshold));
}

/** Al aprobar una operación a crédito se crea la cuenta por pagar/cobrar correspondiente. */
async function createObligationFromTx(tx: Tx, ctx: AuthContext, t: { id: string; organizationId: string; branchId: string | null; kind: TransactionKind; settlement: string; supplierId: string | null; counterpartyName: string | null; concept: string; invoiceUuid: string | null; date: Date; total: Prisma.Decimal | string }, dueDate: Date) {
  if (t.settlement !== "CREDIT") return;
  await tx.financialObligation.create({
    data: {
      organizationId: t.organizationId, branchId: t.branchId, direction: t.kind === "EXPENSE" ? "PAYABLE" : "RECEIVABLE", supplierId: t.supplierId,
      counterpartyName: t.counterpartyName ?? "—", concept: t.concept, documentNumber: t.invoiceUuid, issueDate: t.date, dueDate, totalAmount: t.total.toString(),
      originTransactionId: t.id, createdById: ctx.user.id,
    },
  });
}

export async function createTransaction(ctx: AuthContext, input: TxInput, opts: { tx?: Tx; skipNotify?: boolean } = {}) {
  const built = await buildTransaction(ctx, input);
  assertWriteScope(ctx, "finance:create", built.branchId);
  const run = async (t: Tx) => {
    await assertPeriodOpen(ctx.orgId, built.branchId, built.date, t);
    let status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" = "DRAFT";
    if (input.submit) status = (await needsApproval(ctx.orgId, built.branchId, built.data.total)) ? "PENDING_APPROVAL" : "APPROVED";
    const created = await t.financialTransaction.create({
      data: {
        organizationId: ctx.orgId, ...built.data, status, createdById: ctx.user.id,
        ...(status === "APPROVED" ? { approvedAt: new Date() } : {}),
        lines: { create: built.lines },
      },
    });
    if (status === "APPROVED" && created.dueDate) await createObligationFromTx(t, ctx, created, created.dueDate);
    await audit(ctx, {
      action: "CREATE", entityType: "FinancialTransaction", entityId: created.id, branchId: built.branchId,
      after: { folio: created.folio, kind: created.kind, total: created.total, status, autoApproved: status === "APPROVED" ? "bajo el umbral de aprobación" : undefined },
    }, t);
    return created;
  };
  const created = opts.tx ? await run(opts.tx) : await db.$transaction(run);
  if (created.status === "PENDING_APPROVAL" && !opts.skipNotify) {
    const approvers = (await usersWithPermission(ctx.orgId, "finance:approve", built.branchId)).filter((u) => u !== ctx.user.id);
    await notify(ctx.orgId, approvers, { type: "FINANCE_APPROVAL", priority: "HIGH", title: `Movimiento pendiente de aprobación (folio ${created.folio})`, body: `${created.concept} · ${formatMXN(created.total)}`, link: `/finanzas/movimientos/${created.id}`, entityType: "FinancialTransaction", entityId: created.id });
  }
  return { id: created.id, status: created.status };
}

export async function updateDraftTransaction(ctx: AuthContext, input: TxInput & { id: string }) {
  const prev = await db.financialTransaction.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!prev) throw new NotFoundError();
  if (!["DRAFT", "REJECTED"].includes(prev.status)) throw new AppError("Solo se pueden editar borradores o movimientos rechazados. Para corregir un movimiento aprobado registre un reverso.");
  if (prev.createdById !== ctx.user.id && !can(ctx, "finance:edit", prev.branchId)) throw new ForbiddenError();
  const built = await buildTransaction(ctx, input);
  assertWriteScope(ctx, "finance:create", built.branchId);
  const result = await db.$transaction(async (t) => {
    await assertPeriodOpen(ctx.orgId, built.branchId, built.date, t);
    let status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" = "DRAFT";
    if (input.submit) status = (await needsApproval(ctx.orgId, built.branchId, built.data.total)) ? "PENDING_APPROVAL" : "APPROVED";
    await t.financialTransactionLine.deleteMany({ where: { transactionId: prev.id } });
    // Las partidas se crean antes de cambiar el estado (el trigger bloquea partidas de movimientos aprobados)
    await t.financialTransactionLine.createMany({ data: built.lines.map((l) => ({ ...l, transactionId: prev.id })) });
    const u = await t.financialTransaction.update({
      where: { id: prev.id },
      data: { ...built.data, status, rejectionReason: null, ...(status === "APPROVED" ? { approvedAt: new Date() } : {}) },
    });
    if (status === "APPROVED" && u.dueDate) await createObligationFromTx(t, ctx, u, u.dueDate);
    await audit(ctx, { action: "UPDATE", entityType: "FinancialTransaction", entityId: prev.id, branchId: built.branchId, before: { total: prev.total, status: prev.status }, after: { total: u.total, status } }, t);
    return u;
  });
  return { id: result.id, status: result.status };
}

export async function approveTransaction(ctx: AuthContext, id: string, reason?: string) {
  const t0 = await db.financialTransaction.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!t0) throw new NotFoundError();
  authorize(ctx, "finance:approve", t0.branchId);
  if (t0.status !== "PENDING_APPROVAL") throw new AppError("El movimiento no está pendiente de aprobación.");
  if (t0.createdById === ctx.user.id) throw new ForbiddenError("No puede aprobar un movimiento que usted registró (conflicto de interés).");
  await db.$transaction(async (t) => {
    await assertPeriodOpen(ctx.orgId, t0.branchId, t0.date, t);
    const u = await t.financialTransaction.update({ where: { id }, data: { status: "APPROVED", approvedById: ctx.user.id, approvedAt: new Date() } });
    if (u.settlement === "CREDIT") await createObligationFromTx(t, ctx, u, u.dueDate ?? t0.date);
    await audit(ctx, { action: "APPROVE", entityType: "FinancialTransaction", entityId: id, branchId: t0.branchId, after: { folio: t0.folio, total: t0.total }, context: reason }, t);
    await notify(ctx.orgId, [t0.createdById], { type: "FINANCE_APPROVED", title: `Movimiento aprobado (folio ${t0.folio})`, link: `/finanzas/movimientos/${id}` }, t);
  });
}

export async function rejectTransaction(ctx: AuthContext, id: string, reason?: string) {
  const t0 = await db.financialTransaction.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!t0) throw new NotFoundError();
  authorize(ctx, "finance:reject", t0.branchId);
  if (t0.status !== "PENDING_APPROVAL") throw new AppError("El movimiento no está pendiente de aprobación.");
  if (t0.createdById === ctx.user.id) throw new ForbiddenError("No puede resolver un movimiento que usted registró.");
  if (!reason) throw new AppError("Indique el motivo del rechazo.");
  await db.$transaction(async (t) => {
    await t.financialTransaction.update({ where: { id }, data: { status: "REJECTED", rejectionReason: reason } });
    await audit(ctx, { action: "REJECT", entityType: "FinancialTransaction", entityId: id, branchId: t0.branchId, context: reason }, t);
    await notify(ctx.orgId, [t0.createdById], { type: "FINANCE_REJECTED", priority: "HIGH", title: `Movimiento rechazado (folio ${t0.folio})`, body: reason, link: `/finanzas/movimientos/${id}` }, t);
  });
}

export async function submitDraft(ctx: AuthContext, id: string) {
  const t0 = await db.financialTransaction.findFirst({ where: { id, organizationId: ctx.orgId }, include: { lines: true } });
  if (!t0) throw new NotFoundError();
  if (t0.status !== "DRAFT" && t0.status !== "REJECTED") throw new AppError("Solo se envían borradores.");
  if (t0.createdById !== ctx.user.id && !can(ctx, "finance:edit", t0.branchId)) throw new ForbiddenError();
  assertWriteScope(ctx, "finance:create", t0.branchId);
  const pending = await needsApproval(ctx.orgId, t0.branchId, t0.total.toString());
  await db.$transaction(async (t) => {
    await assertPeriodOpen(ctx.orgId, t0.branchId, t0.date, t);
    const u = await t.financialTransaction.update({ where: { id }, data: { status: pending ? "PENDING_APPROVAL" : "APPROVED", rejectionReason: null, ...(pending ? {} : { approvedAt: new Date() }) } });
    if (!pending && u.settlement === "CREDIT") await createObligationFromTx(t, ctx, u, u.dueDate ?? t0.date);
    await audit(ctx, { action: "SUBMIT", entityType: "FinancialTransaction", entityId: id, branchId: t0.branchId, after: { status: u.status } }, t);
  });
  if (pending) {
    const approvers = (await usersWithPermission(ctx.orgId, "finance:approve", t0.branchId)).filter((u) => u !== t0.createdById);
    await notify(ctx.orgId, approvers, { type: "FINANCE_APPROVAL", priority: "HIGH", title: `Movimiento pendiente de aprobación (folio ${t0.folio})`, link: `/finanzas/movimientos/${id}` });
  }
}

/** Reverso: movimiento espejo con importes negativos, fechado hoy (periodo abierto). */
export async function reverseTransaction(ctx: AuthContext, id: string, reason: string) {
  const t0 = await db.financialTransaction.findFirst({ where: { id, organizationId: ctx.orgId }, include: { lines: true, reversedBy: true, obligation: { include: { payments: true } }, obligationPayment: true } });
  if (!t0) throw new NotFoundError();
  authorize(ctx, "finance:reverse", t0.branchId);
  if (t0.status !== "APPROVED") throw new AppError("Solo se revierten movimientos aprobados. Los borradores pueden editarse.");
  if (t0.isReversal) throw new AppError("Un reverso no puede revertirse; registre un nuevo movimiento.");
  if (t0.reversedBy) throw new AppError("Este movimiento ya fue revertido.");
  if (t0.obligation && t0.obligation.payments.length) throw new AppError("La cuenta por pagar/cobrar generada ya tiene pagos. Revierta primero esos pagos.");
  const today = parseDateOnly(new Date().toISOString().slice(0, 10));
  return db.$transaction(async (t) => {
    await assertPeriodOpen(ctx.orgId, t0.branchId, today, t);
    const neg = (v: { toString(): string }) => dec(v).neg().toFixed(2);
    const r = await t.financialTransaction.create({
      data: {
        organizationId: t0.organizationId, branchId: t0.branchId, kind: t0.kind, date: today, concept: `Reverso de folio ${t0.folio}: ${t0.concept}`.slice(0, 200),
        description: reason, settlement: t0.settlement, affectsCash: t0.affectsCash, accountId: t0.accountId, counterAccountId: t0.counterAccountId,
        paymentMethod: t0.paymentMethod, counterpartyName: t0.counterpartyName, supplierId: t0.supplierId, campaignId: t0.campaignId,
        subtotal: neg(t0.subtotal), taxAmount: neg(t0.taxAmount), total: neg(t0.total), hasInvoice: t0.hasInvoice, invoiceUuid: t0.invoiceUuid,
        status: "APPROVED", approvedAt: new Date(), isReversal: true, reversesId: t0.id, createdById: ctx.user.id, notes: `Reverso registrado por ${ctx.user.name}`,
        lines: {
          create: t0.lines.map((l) => ({
            categoryId: l.categoryId, description: l.description, taxConfigurationId: l.taxConfigurationId, taxTreatment: l.taxTreatment, taxRate: l.taxRate,
            taxIncluded: l.taxIncluded, taxCreditable: l.taxCreditable, base: neg(l.base), taxAmount: neg(l.taxAmount), total: neg(l.total),
          })),
        },
      },
    });
    if (t0.obligation) await t.financialObligation.update({ where: { id: t0.obligation.id }, data: { status: "CANCELLED", notes: `Cancelada por reverso del folio ${t0.folio}` } });
    if (t0.obligationPayment) {
      const o = await t.financialObligation.findUniqueOrThrow({ where: { id: t0.obligationPayment.obligationId } });
      const paid = dec(o.paidAmount).minus(dec(t0.obligationPayment.amount));
      await t.financialObligation.update({ where: { id: o.id }, data: { paidAmount: paid.toFixed(2), status: obligationStatus(o.totalAmount, paid) } });
    }
    await audit(ctx, { action: "REVERSE", entityType: "FinancialTransaction", entityId: t0.id, branchId: t0.branchId, after: { reversalId: r.id, reversalFolio: r.folio }, context: reason }, t);
    await audit(ctx, { action: "CREATE", entityType: "FinancialTransaction", entityId: r.id, branchId: t0.branchId, after: { reverses: t0.folio, total: r.total }, context: reason }, t);
    return { id: r.id };
  });
}

// ------------------------------------------------------------------ Cuentas por pagar / cobrar

export async function createObligation(ctx: AuthContext, input: z.infer<typeof obligationSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, "finance:create", branchId);
  if (parseDateOnly(input.dueDate) < parseDateOnly(input.issueDate)) throw new AppError("El vencimiento no puede ser anterior a la emisión.");
  return db.$transaction(async (t) => {
    const o = await t.financialObligation.create({
      data: {
        organizationId: ctx.orgId, branchId, direction: input.direction, supplierId: input.supplierId, counterpartyName: input.counterpartyName, concept: input.concept,
        documentNumber: input.documentNumber, issueDate: parseDateOnly(input.issueDate), dueDate: parseDateOnly(input.dueDate), totalAmount: input.totalAmount, notes: input.notes, createdById: ctx.user.id,
      },
    });
    await audit(ctx, { action: "CREATE", entityType: "FinancialObligation", entityId: o.id, branchId, after: { direction: o.direction, total: o.totalAmount, concept: o.concept }, context: "Registro de obligación sin efecto en resultados (saldo previo, préstamo u otro)" }, t);
    return { id: o.id };
  });
}

export async function registerPayment(ctx: AuthContext, input: z.infer<typeof paymentSchema>) {
  const o = await db.financialObligation.findFirst({ where: { id: input.obligationId, organizationId: ctx.orgId } });
  if (!o) throw new NotFoundError();
  assertWriteScope(ctx, "finance:create", o.branchId);
  if (o.status === "PAID" || o.status === "CANCELLED") throw new AppError("La obligación ya está liquidada o cancelada.");
  const balance = dec(o.totalAmount).minus(dec(o.paidAmount));
  if (dec(input.amount).gt(balance)) throw new AppError(`El pago excede el saldo pendiente (${formatMXN(balance)}).`);
  if (await needsApproval(ctx.orgId, o.branchId, input.amount) && !can(ctx, "finance:approve", o.branchId)) {
    throw new ForbiddenError("El importe supera el umbral de aprobación: el pago debe registrarlo un usuario con permiso de aprobación.");
  }
  const date = parseDateOnly(input.date);
  return db.$transaction(async (t) => {
    await assertPeriodOpen(ctx.orgId, o.branchId, date, t);
    const acc = await t.financialAccount.findFirst({ where: { id: input.accountId, organizationId: ctx.orgId, archivedAt: null } });
    if (!acc || (acc.branchId && acc.branchId !== o.branchId)) throw new AppError("Cuenta inválida para esta obligación.");
    const kind = o.direction === "PAYABLE" ? "PAYABLE_PAYMENT" : "RECEIVABLE_COLLECTION";
    const amount = toMoneyString(input.amount);
    const tr = await t.financialTransaction.create({
      data: {
        organizationId: ctx.orgId, branchId: o.branchId, kind, date, concept: `${o.direction === "PAYABLE" ? "Pago" : "Cobro"}: ${o.concept}`.slice(0, 200), settlement: "PAID", affectsCash: true,
        accountId: acc.id, paymentMethod: input.paymentMethod, counterpartyName: o.counterpartyName, supplierId: o.supplierId, subtotal: amount, taxAmount: "0.00", total: amount,
        status: "APPROVED", approvedAt: new Date(), createdById: ctx.user.id, notes: input.notes,
        lines: { create: [{ base: amount, taxAmount: "0.00", total: amount, taxTreatment: "NOT_SUBJECT", description: "Liquidación de cuenta (sin efecto en resultados)" }] },
      },
    });
    await t.obligationPayment.create({ data: { obligationId: o.id, date, amount, transactionId: tr.id, createdById: ctx.user.id } });
    const paid = dec(o.paidAmount).plus(dec(amount));
    await t.financialObligation.update({ where: { id: o.id }, data: { paidAmount: paid.toFixed(2), status: obligationStatus(o.totalAmount, paid) } });
    await audit(ctx, { action: "PAY", entityType: "FinancialObligation", entityId: o.id, branchId: o.branchId, after: { amount, transactionId: tr.id, folio: tr.folio } }, t);
    return { id: tr.id };
  });
}

export async function cancelObligation(ctx: AuthContext, input: z.infer<typeof cancelObligationSchema>) {
  const o = await db.financialObligation.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { payments: true } });
  if (!o) throw new NotFoundError();
  authorize(ctx, "finance:approve", o.branchId);
  if (o.originTransactionId) throw new AppError("Esta cuenta proviene de un movimiento: revierta el movimiento de origen.");
  if (o.payments.length) throw new AppError("La obligación tiene pagos registrados; no puede cancelarse.");
  await db.$transaction(async (t) => {
    await t.financialObligation.update({ where: { id: o.id }, data: { status: "CANCELLED" } });
    await audit(ctx, { action: "CANCEL", entityType: "FinancialObligation", entityId: o.id, branchId: o.branchId, context: input.reason }, t);
  });
}

// ------------------------------------------------------------------ Presupuestos

export async function saveBudget(ctx: AuthContext, input: z.infer<typeof budgetSchema>) {
  const branchId = parseBranchField(input.branchId);
  authorize(ctx, "finance:budget", branchId);
  return db.$transaction(async (t) => {
    if (input.id) {
      const b = await t.budget.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
      if (!b) throw new NotFoundError();
      authorize(ctx, "finance:budget", b.branchId);
      if (b.status !== "DRAFT") throw new AppError("Solo se editan presupuestos en borrador.");
    }
    const data = { name: input.name, year: input.year, branchId, departmentId: input.departmentId, notes: input.notes };
    const b = input.id ? await t.budget.update({ where: { id: input.id }, data }) : await t.budget.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Budget", entityId: b.id, branchId, after: data }, t);
    return { id: b.id };
  });
}

export async function saveBudgetLines(ctx: AuthContext, input: z.infer<typeof budgetLinesSchema>) {
  const b = await db.budget.findFirst({ where: { id: input.budgetId, organizationId: ctx.orgId } });
  if (!b) throw new NotFoundError();
  authorize(ctx, "finance:budget", b.branchId);
  if (b.status !== "DRAFT") throw new AppError("El presupuesto ya fue autorizado; no puede modificarse.");
  const cats = new Set((await db.financialCategory.findMany({ where: { organizationId: ctx.orgId }, select: { id: true } })).map((c) => c.id));
  const lines = input.lines.filter((l) => l.amount && dec(l.amount).gt(0));
  if (lines.some((l) => !cats.has(l.categoryId))) throw new AppError("Categoría inválida.");
  await db.$transaction(async (t) => {
    await t.budgetLine.deleteMany({ where: { budgetId: b.id } });
    await t.budgetLine.createMany({ data: lines.map((l) => ({ budgetId: b.id, categoryId: l.categoryId, month: l.month, amount: toMoneyString(l.amount) })) });
    await audit(ctx, { action: "UPDATE", entityType: "Budget", entityId: b.id, branchId: b.branchId, after: { lines: lines.length, total: sum(lines.map((l) => l.amount)).toFixed(2) } }, t);
  });
}

export async function decideBudget(ctx: AuthContext, input: z.infer<typeof budgetDecisionSchema>) {
  const b = await db.budget.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!b) throw new NotFoundError();
  if (input.status === "APPROVED") {
    authorize(ctx, "finance:approve", b.branchId);
    if (b.createdById === ctx.user.id) throw new ForbiddenError("Un presupuesto debe autorizarlo un usuario distinto a quien lo elaboró.");
    if (b.status !== "DRAFT") throw new AppError("Solo se autorizan presupuestos en borrador.");
  } else authorize(ctx, "finance:budget", b.branchId);
  if (input.status === "DRAFT" && b.status !== "APPROVED") throw new AppError("Solo un presupuesto autorizado puede regresar a borrador.");
  if (input.status === "DRAFT") authorize(ctx, "finance:approve", b.branchId);
  await db.$transaction(async (t) => {
    await t.budget.update({ where: { id: b.id }, data: { status: input.status, ...(input.status === "APPROVED" ? { approvedById: ctx.user.id, approvedAt: new Date() } : {}) } });
    await audit(ctx, { action: input.status === "APPROVED" ? "APPROVE" : "STATUS", entityType: "Budget", entityId: b.id, branchId: b.branchId, after: { status: input.status }, context: input.reason }, t);
  });
}

// ------------------------------------------------------------------ Cierres mensuales

export async function closingReview(ctx: AuthContext, branchId: string | null, year: number, month: number) {
  const { start, end } = monthRange(year, month);
  const scope = branchId ? { branchId } : {};
  const where = { organizationId: ctx.orgId, date: { gte: start, lt: end }, ...scope };
  const [pending, drafts, rejected, approved, uncategorized, noInvoiceCreditable] = await Promise.all([
    db.financialTransaction.count({ where: { ...where, status: "PENDING_APPROVAL" } }),
    db.financialTransaction.count({ where: { ...where, status: "DRAFT" } }),
    db.financialTransaction.count({ where: { ...where, status: "REJECTED" } }),
    db.financialTransaction.findMany({ where: { ...where, status: "APPROVED" }, select: { kind: true, total: true, affectsCash: true } }),
    db.financialTransactionLine.count({ where: { transaction: { ...where, status: "APPROVED", kind: { in: ["INCOME", "EXPENSE"] } }, categoryId: null } }),
    db.financialTransactionLine.count({ where: { transaction: { ...where, status: "APPROVED", hasInvoice: false }, taxCreditable: true } }),
  ]);
  const income = sum(approved.filter((t) => t.kind === "INCOME").map((t) => t.total));
  const expense = sum(approved.filter((t) => t.kind === "EXPENSE").map((t) => t.total));
  const issues: { level: "error" | "warning"; message: string }[] = [];
  if (pending) issues.push({ level: "error", message: `${pending} movimiento(s) pendientes de aprobación.` });
  if (drafts) issues.push({ level: "warning", message: `${drafts} borrador(es) sin enviar en el periodo.` });
  if (rejected) issues.push({ level: "warning", message: `${rejected} movimiento(s) rechazados sin corregir.` });
  if (uncategorized) issues.push({ level: "error", message: `${uncategorized} partida(s) de ingreso/gasto sin categoría.` });
  if (noInvoiceCreditable) issues.push({ level: "error", message: `${noInvoiceCreditable} partida(s) con IVA acreditable sin comprobante.` });
  return { summary: { approvedCount: approved.length, income: income.toFixed(2), expense: expense.toFixed(2) }, issues };
}

export async function prepareClosing(ctx: AuthContext, input: z.infer<typeof closingSchema>) {
  const branchId = parseBranchField(input.branchId);
  authorize(ctx, "finance:close", branchId);
  const scopeKey = branchId ?? "ORG";
  const review = await closingReview(ctx, branchId, input.year, input.month);
  return db.$transaction(async (t) => {
    const existing = await t.monthlyClosing.findUnique({ where: { organizationId_scopeKey_year_month: { organizationId: ctx.orgId, scopeKey, year: input.year, month: input.month } } });
    if (existing?.status === "CLOSED") throw new AppError("El periodo ya está cerrado.");
    const data = { summary: review.summary, issues: review.issues, preparedById: ctx.user.id, status: "IN_REVIEW" as const };
    const c = existing
      ? await t.monthlyClosing.update({ where: { id: existing.id }, data })
      : await t.monthlyClosing.create({ data: { organizationId: ctx.orgId, branchId, scopeKey, year: input.year, month: input.month, ...data } });
    await audit(ctx, { action: "PREPARE", entityType: "MonthlyClosing", entityId: c.id, branchId, after: { period: `${input.year}-${input.month}`, issues: review.issues.length } }, t);
    return { id: c.id };
  });
}

export async function closePeriod(ctx: AuthContext, id: string, notes?: string) {
  const c = await db.monthlyClosing.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!c) throw new NotFoundError();
  authorize(ctx, "finance:close", c.branchId);
  if (c.status === "CLOSED") throw new AppError("El periodo ya está cerrado.");
  const review = await closingReview(ctx, c.branchId, c.year, c.month);
  const blocking = review.issues.filter((i) => i.level === "error");
  if (blocking.length) throw new AppError(`No es posible cerrar: ${blocking.map((b) => b.message).join(" ")}`);
  await db.$transaction(async (t) => {
    await t.monthlyClosing.update({ where: { id }, data: { status: "CLOSED", closedById: ctx.user.id, closedAt: new Date(), summary: review.summary, issues: review.issues, notes } });
    await audit(ctx, { action: "CLOSE", entityType: "MonthlyClosing", entityId: id, branchId: c.branchId, after: { period: `${c.year}-${c.month}`, ...review.summary }, context: notes }, t);
  });
}

export async function reopenPeriod(ctx: AuthContext, id: string, reason?: string) {
  const c = await db.monthlyClosing.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!c) throw new NotFoundError();
  authorize(ctx, "finance:close", null, "Reabrir un periodo cerrado requiere autoridad corporativa.");
  if (c.status !== "CLOSED") throw new AppError("El periodo no está cerrado.");
  if (!reason || reason.length < 10) throw new AppError("Documente el motivo de la reapertura (mínimo 10 caracteres).");
  await db.$transaction(async (t) => {
    await t.monthlyClosing.update({ where: { id }, data: { status: "REOPENED", reopenReason: reason } });
    await audit(ctx, { action: "REOPEN", entityType: "MonthlyClosing", entityId: id, branchId: c.branchId, context: reason }, t);
  });
}

// ------------------------------------------------------------------ Consultas para reportes

/** Filtro de alcance para finanzas (respeta sucursal activa; corporativo solo con ámbito "*"). */
export function financeScope(ctx: AuthContext, branchFilter?: string | null): Prisma.FinancialTransactionWhereInput {
  const scopes = scopesFor(ctx, "finance:view");
  const active = branchFilter === undefined ? ctx.activeBranchId : branchFilter;
  if (active === "CORPORATE") return scopes === ORG ? { branchId: null } : { id: "__none__" };
  if (active) return scopes === ORG || scopes.includes(active) ? { branchId: active } : { id: "__none__" };
  return scopes === ORG ? {} : { branchId: { in: scopes } };
}

export async function reportLines(ctx: AuthContext, from: Date, to: Date, branchFilter?: string | null) {
  return db.financialTransactionLine.findMany({
    where: { transaction: { organizationId: ctx.orgId, status: "APPROVED", date: { gte: from, lt: to }, ...financeScope(ctx, branchFilter) } },
    include: { category: true, transaction: { select: { kind: true, date: true, branchId: true, hasInvoice: true } } },
  });
}

export async function reportTransactions(ctx: AuthContext, from: Date, to: Date, branchFilter?: string | null) {
  return db.financialTransaction.findMany({
    where: { organizationId: ctx.orgId, status: "APPROVED", date: { gte: from, lt: to }, ...financeScope(ctx, branchFilter) },
    select: { id: true, kind: true, total: true, affectsCash: true, accountId: true, counterAccountId: true, date: true, branchId: true },
  });
}
