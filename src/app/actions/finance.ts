"use server";
import { action } from "@/server/action";
import { AppError } from "@/server/errors";
import {
  accountSchema, categorySchema, taxConfigSchema, transactionSchema, decisionSchema, reverseSchema, obligationSchema, paymentSchema, cancelObligationSchema,
  budgetSchema, budgetLinesSchema, budgetDecisionSchema, closingSchema, closingActionSchema,
} from "@/modules/finance/schemas";
import {
  saveAccount, saveCategory, saveTaxConfig, createTransaction, updateDraftTransaction, approveTransaction, rejectTransaction, reverseTransaction, submitDraft,
  createObligation, registerPayment, cancelObligation, saveBudget, saveBudgetLines, decideBudget, prepareClosing, closePeriod, reopenPeriod,
} from "@/modules/finance/service";

export const saveAccountAction = action(accountSchema, async (i, ctx) => saveAccount(ctx, i));
export const saveCategoryAction = action(categorySchema, async (i, ctx) => saveCategory(ctx, i));
export const saveTaxConfigAction = action(taxConfigSchema, async (i, ctx) => saveTaxConfig(ctx, i));
export const saveTransactionAction = action(transactionSchema, async (i, ctx) => {
  if (i.id) return updateDraftTransaction(ctx, { ...i, id: i.id });
  return createTransaction(ctx, i);
});
export const approveTransactionAction = action(decisionSchema, async (i, ctx) => approveTransaction(ctx, i.id, i.reason));
export const rejectTransactionAction = action(decisionSchema, async (i, ctx) => rejectTransaction(ctx, i.id, i.reason));
export const submitDraftAction = action(decisionSchema, async (i, ctx) => submitDraft(ctx, i.id));
export const reverseTransactionAction = action(reverseSchema, async (i, ctx) => {
  if (!i.reason) throw new AppError("Indique el motivo.");
  return reverseTransaction(ctx, i.id, i.reason);
});
export const createObligationAction = action(obligationSchema, async (i, ctx) => createObligation(ctx, i));
export const registerPaymentAction = action(paymentSchema, async (i, ctx) => registerPayment(ctx, i));
export const cancelObligationAction = action(cancelObligationSchema, async (i, ctx) => cancelObligation(ctx, i));
export const saveBudgetAction = action(budgetSchema, async (i, ctx) => saveBudget(ctx, i));
export const saveBudgetLinesAction = action(budgetLinesSchema, async (i, ctx) => saveBudgetLines(ctx, i));
export const decideBudgetAction = action(budgetDecisionSchema, async (i, ctx) => decideBudget(ctx, i));
export const prepareClosingAction = action(closingSchema, async (i, ctx) => prepareClosing(ctx, i));
export const closePeriodAction = action(closingActionSchema, async (i, ctx) => closePeriod(ctx, i.id, i.notes ?? i.reason));
export const reopenPeriodAction = action(closingActionSchema, async (i, ctx) => reopenPeriod(ctx, i.id, i.reason));
