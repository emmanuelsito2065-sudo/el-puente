"use server";
import { action } from "@/server/action";
import { idOnly } from "@/modules/common-schemas";
import { templateSchema, criterionSchema, deleteCriterionSchema, evaluationSchema, evaluationScoresSchema, bonusPlanSchema, bonusRuleSchema, bonusAwardSchema, awardDecisionSchema, positionTemplateSchema, selfEvaluationSchema } from "@/modules/performance/schemas";
import { createPositionTemplate, createSelfEvaluation } from "@/modules/performance/development";
import { saveTemplate, saveCriterion, deleteCriterion, createEvaluation, saveEvaluationScores, acknowledgeEvaluation, saveBonusPlan, saveBonusRule, calculateAward, decideAward } from "@/modules/performance/service";

export const saveTemplateAction = action(templateSchema, async (i, ctx) => saveTemplate(ctx, i));
export const saveCriterionAction = action(criterionSchema, async (i, ctx) => saveCriterion(ctx, i));
export const deleteCriterionAction = action(deleteCriterionSchema, async (i, ctx) => deleteCriterion(ctx, i.id));
export const createEvaluationAction = action(evaluationSchema, async (i, ctx) => createEvaluation(ctx, i));
export const saveEvaluationScoresAction = action(evaluationScoresSchema, async (i, ctx) => saveEvaluationScores(ctx, i));
export const acknowledgeEvaluationAction = action(idOnly, async (i, ctx) => acknowledgeEvaluation(ctx, i.id));
export const saveBonusPlanAction = action(bonusPlanSchema, async (i, ctx) => saveBonusPlan(ctx, i));
export const saveBonusRuleAction = action(bonusRuleSchema, async (i, ctx) => saveBonusRule(ctx, i));
export const calculateAwardAction = action(bonusAwardSchema, async (i, ctx) => calculateAward(ctx, i));
export const decideAwardAction = action(awardDecisionSchema, async (i, ctx) => decideAward(ctx, i));
export const createPositionTemplateAction = action(positionTemplateSchema, async (i, ctx) => createPositionTemplate(ctx, i));
export const createSelfEvaluationAction = action(selfEvaluationSchema, async (i, ctx) => createSelfEvaluation(ctx, i));
