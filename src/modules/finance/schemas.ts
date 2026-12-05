import { z } from "zod";
import { reqStr, optStr, optId, dateStr, optDate, moneyStr, boolish, intStr } from "@/lib/zod-helpers";
import { SYSTEM_YEAR_MIN, SYSTEM_YEAR_MAX } from "@/lib/dates";

export const KINDS = [
  "INCOME", "EXPENSE", "TRANSFER", "LOAN_RECEIVED", "LOAN_REPAYMENT", "CAPITAL_CONTRIBUTION", "OWNER_WITHDRAWAL",
  "ASSET_PURCHASE", "ADVANCE_RECEIVED", "ADVANCE_PAID",
] as const;

export const accountSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 120), type: z.enum(["CASH", "BANK", "CARD", "OTHER"]), branchId: z.string().min(1, "Seleccione el ámbito."),
  bankName: optStr(120), last4: z.string().trim().regex(/^\d{0,4}$/, "Máximo 4 dígitos.").optional().nullable().transform((v) => v || null),
  openingBalance: z.string().trim().regex(/^-?\d{1,12}(\.\d{1,2})?$/, "Importe inválido."), openingDate: dateStr,
});

export const categorySchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 120), kind: z.enum(["INCOME", "EXPENSE"]),
  statementGroup: z.enum(["REVENUE", "SALES_RETURNS", "COST_OF_SALES", "OPERATING_EXPENSE", "OTHER_INCOME", "OTHER_EXPENSE", "INCOME_TAX"]),
  code: optStr(20), parentId: optId, isActive: boolish,
});

export const taxConfigSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 80), treatment: z.enum(["TAXED", "ZERO_RATE", "EXEMPT", "NOT_SUBJECT"]),
  ratePct: z.string().regex(/^\d{1,2}(\.\d{1,2})?$/, "Tasa inválida (porcentaje)."), isActive: boolish, notes: optStr(500),
});

export const lineSchema = z.object({
  categoryId: optId,
  description: optStr(300),
  amount: moneyStr,
  taxConfigurationId: optId,
  taxIncluded: boolish,
  taxCreditable: boolish,
});

export const transactionSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(KINDS),
  branchId: z.string().min(1, "Seleccione el ámbito."),
  date: dateStr,
  concept: reqStr("El concepto", 200),
  description: optStr(2000),
  settlement: z.enum(["PAID", "CREDIT"]).default("PAID"),
  dueDate: optDate,
  accountId: optId,
  counterAccountId: optId,
  paymentMethod: z.enum(["CASH", "TRANSFER", "CARD", "CHECK", "OTHER"]).optional().nullable().or(z.literal("").transform(() => null)),
  counterpartyName: optStr(200),
  supplierId: optId,
  campaignId: optId,
  hasInvoice: boolish,
  invoiceUuid: z.string().trim().optional().nullable().refine((v) => !v || /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(v), "UUID de CFDI inválido.").transform((v) => (v ? v.toUpperCase() : null)),
  responsibleName: optStr(150),
  notes: optStr(2000),
  isAdjustment: boolish.optional(),
  adjustsPeriod: z.string().regex(/^\d{4}-\d{2}$/).optional().nullable().or(z.literal("").transform(() => null)),
  lines: z.array(lineSchema).min(1, "Agregue al menos una partida.").max(50),
  submit: z.boolean().default(true),
});

export const decisionSchema = z.object({ id: z.string().min(1), reason: z.string().trim().max(1000).optional() });
export const reverseSchema = z.object({ id: z.string().min(1), reason: z.string().trim().min(5, "Explique el motivo del reverso.").max(1000) });

export const obligationSchema = z.object({
  direction: z.enum(["PAYABLE", "RECEIVABLE"]), branchId: z.string().min(1, "Seleccione el ámbito."), supplierId: optId, counterpartyName: reqStr("La contraparte", 200),
  concept: reqStr("El concepto", 200), documentNumber: optStr(60), issueDate: dateStr, dueDate: dateStr, totalAmount: moneyStr, notes: optStr(1000),
});

export const paymentSchema = z.object({
  obligationId: z.string().min(1), date: dateStr, amount: moneyStr, accountId: z.string().min(1, "Seleccione la cuenta."),
  paymentMethod: z.enum(["CASH", "TRANSFER", "CARD", "CHECK", "OTHER"]), notes: optStr(500),
});

export const cancelObligationSchema = z.object({ id: z.string().min(1), reason: z.string().trim().min(5, "Indique el motivo.").max(1000) });

export const budgetSchema = z.object({ id: z.string().optional(), name: reqStr("El nombre", 150), year: intStr(SYSTEM_YEAR_MIN, SYSTEM_YEAR_MAX), branchId: z.string().min(1, "Seleccione el ámbito."), departmentId: optId, notes: optStr(1000) });
export const budgetLinesSchema = z.object({ budgetId: z.string().min(1), lines: z.array(z.object({ categoryId: z.string().min(1), month: z.number().int().min(1).max(12), amount: z.string().regex(/^\d{0,12}(\.\d{1,2})?$/) })).max(2000) });
export const budgetDecisionSchema = z.object({ id: z.string().min(1), status: z.enum(["APPROVED", "CLOSED", "DRAFT"]), reason: z.string().optional() });

export const closingSchema = z.object({ branchId: z.string().min(1), year: intStr(SYSTEM_YEAR_MIN, SYSTEM_YEAR_MAX), month: intStr(1, 12) });
export const closingActionSchema = z.object({ id: z.string().min(1), reason: z.string().trim().max(1000).optional(), notes: z.string().trim().max(2000).optional() });
