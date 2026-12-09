import { z } from "zod";
import { reqStr, optStr, optId, dateStr, moneyStr, boolish, reqId } from "@/lib/zod-helpers";

export const templateSchema = z.object({ id: z.string().optional(), name: reqStr("El nombre", 150), description: optStr(2000), positionId: optId, isActive: boolish });
export const criterionSchema = z.object({
  id: z.string().optional(), templateId: z.string().min(1), name: reqStr("El criterio", 150), description: optStr(1000),
  weight: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Ponderación inválida."),
});
export const deleteCriterionSchema = z.object({ id: z.string().min(1) });

export const evaluationSchema = z.object({ employeeId: reqId("Seleccione el empleado."), templateId: reqId("Seleccione la plantilla."), periodStart: dateStr, periodEnd: dateStr });

export const evaluationScoresSchema = z.object({
  id: z.string().min(1),
  scores: z.record(z.string(), z.string()),
  comments: z.record(z.string(), z.string()).optional(),
  strengths: optStr(5000),
  improvements: optStr(5000),
  improvementPlan: optStr(5000),
  submit: z.boolean(),
});

export const bonusPlanSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 150), description: optStr(2000), branchId: z.string().min(1, "Seleccione el ámbito."),
  periodStart: dateStr, periodEnd: dateStr, baseAmount: moneyStr, minAchievement: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Porcentaje inválido."),
  status: z.enum(["DRAFT", "ACTIVE", "CLOSED"]),
});

export const bonusRuleSchema = z.object({
  id: z.string().optional(), planId: z.string().min(1), name: reqStr("El nombre", 150), metric: reqStr("La métrica", 200),
  target: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Meta inválida."), weight: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Ponderación inválida."), description: optStr(1000),
});

export const bonusAwardSchema = z.object({
  planId: z.string().min(1),
  employeeId: reqId("Seleccione el empleado."),
  achieved: z.record(z.string(), z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Valor inválido.")),
  finalAmount: z.string().optional().nullable(),
  notes: optStr(2000),
});

export const awardDecisionSchema = z.object({ id: z.string().min(1), decision: z.enum(["SUBMIT", "APPROVE", "REJECT", "PAY"]), reason: z.string().optional(), accountId: z.string().optional() });

export const positionTemplateSchema = z.object({ positionId: reqId("Elija el puesto.") });
export const selfEvaluationSchema = z.object({ id: z.string().min(1) });
