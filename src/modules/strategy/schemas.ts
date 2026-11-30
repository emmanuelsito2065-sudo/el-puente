import { z } from "zod";
import { reqStr, optStr, optId, dateStr, optDate, optMoney, intStr, decStr } from "@/lib/zod-helpers";

const scope = z.string().min(1, "Seleccione el ámbito.");

export const analysisSchema = z.object({ id: z.string().optional(), title: reqStr("El título", 200), description: optStr(3000), analysisDate: dateStr, branchId: scope });

export const swotItemSchema = z.object({
  id: z.string().optional(), analysisId: z.string().min(1), quadrant: z.enum(["STRENGTH", "WEAKNESS", "OPPORTUNITY", "THREAT"]),
  description: reqStr("La descripción", 1000), impact: intStr(1, 5), ownerUserId: optId, evidence: optStr(2000), actions: optStr(2000),
});

export const pestelFactorSchema = z.object({
  id: z.string().optional(), analysisId: z.string().min(1), category: z.enum(["POLITICAL", "ECONOMIC", "SOCIAL", "TECHNOLOGICAL", "ECOLOGICAL", "LEGAL"]),
  description: reqStr("La descripción", 1000), impact: intStr(1, 5), probability: intStr(1, 5), response: optStr(2000), ownerUserId: optId,
});

export const objectiveSchema = z.object({
  id: z.string().optional(), title: reqStr("El objetivo", 200), description: optStr(3000), indicator: reqStr("El indicador", 200), unit: optStr(40),
  baselineValue: decStr, targetValue: decStr, currentValue: decStr.optional(), startDate: optDate, dueDate: dateStr, ownerUserId: optId,
  branchId: scope, departmentId: optId, parentId: optId,
  status: z.enum(["NOT_STARTED", "ON_TRACK", "AT_RISK", "OFF_TRACK", "ACHIEVED", "CANCELLED"]),
});

export const progressSchema = z.object({ objectiveId: z.string().min(1), value: decStr, note: optStr(1000) });

export const actionPlanSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 200), description: optStr(3000), initiatives: optStr(3000), objectiveId: optId, ownerUserId: optId,
  startDate: optDate, dueDate: optDate, budget: optMoney, risks: optStr(2000), results: optStr(2000), branchId: scope,
  status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]),
});

export const riskSchema = z.object({
  id: z.string().optional(), title: reqStr("El riesgo", 200), description: optStr(2000), probability: intStr(1, 5), impact: intStr(1, 5), mitigation: optStr(2000),
  ownerUserId: optId, objectiveId: optId, projectId: optId, branchId: scope, status: z.enum(["IDENTIFIED", "MITIGATING", "MONITORING", "CLOSED"]),
});

export const deleteItemSchema = z.object({ id: z.string().min(1), kind: z.enum(["SWOT", "PESTEL"]) });
