"use server";
import { action } from "@/server/action";
import { analysisSchema, swotItemSchema, pestelFactorSchema, objectiveSchema, progressSchema, actionPlanSchema, riskSchema, deleteItemSchema } from "@/modules/strategy/schemas";
import { saveAnalysis, saveSwotItem, savePestelFactor, deleteAnalysisItem, saveObjective, recordProgress, saveActionPlan, saveRisk } from "@/modules/strategy/service";

export const saveSwotAction = action(analysisSchema, async (i, ctx) => saveAnalysis(ctx, "SWOT", i));
export const savePestelAction = action(analysisSchema, async (i, ctx) => saveAnalysis(ctx, "PESTEL", i));
export const saveSwotItemAction = action(swotItemSchema, async (i, ctx) => saveSwotItem(ctx, i));
export const savePestelFactorAction = action(pestelFactorSchema, async (i, ctx) => savePestelFactor(ctx, i));
export const deleteAnalysisItemAction = action(deleteItemSchema, async (i, ctx) => deleteAnalysisItem(ctx, i.kind, i.id));
export const saveObjectiveAction = action(objectiveSchema, async (i, ctx) => saveObjective(ctx, i));
export const recordProgressAction = action(progressSchema, async (i, ctx) => recordProgress(ctx, i));
export const saveActionPlanAction = action(actionPlanSchema, async (i, ctx) => saveActionPlan(ctx, i));
export const saveRiskAction = action(riskSchema, async (i, ctx) => saveRisk(ctx, i));
