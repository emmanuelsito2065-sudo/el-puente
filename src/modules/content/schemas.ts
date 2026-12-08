import { z } from "zod";
import { reqStr, optStr, optId, dateStr, moneyStr } from "@/lib/zod-helpers";

const scope = z.string().min(1, "Seleccione el ámbito.");

export const campaignSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 200), type: z.enum(["CAMPAIGN", "PROMOTION", "EVENT"]), objective: reqStr("El objetivo", 2000), audience: optStr(1000),
  message: optStr(3000), channels: z.array(z.string()).default([]), budget: moneyStr, startDate: dateStr, endDate: dateStr, ownerUserId: optId, branchId: scope,
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"]), kpis: optStr(2000), results: optStr(5000),
});
export const commercialDateSchema = z.object({ id: z.string().optional(), name: reqStr("El nombre", 150), date: dateStr, notes: optStr(1000), branchId: scope });

export const procedureStepsSchema = z.array(z.object({ instruction: z.string().trim().min(1), responsible: z.string().optional(), evidence: z.string().optional() }));

export const procedureSchema = z.object({
  id: z.string().optional(), code: z.string().trim().toUpperCase().regex(/^[A-Z0-9._-]{2,30}$/, "Clave de 2 a 30 caracteres."), title: reqStr("El nombre", 200),
  kind: z.enum(["PROCEDURE", "PROTOCOL", "INSTRUCTION", "STANDARD", "CHECKLIST"]), objective: reqStr("El objetivo", 3000), scope: optStr(3000), resources: optStr(3000), expectedResult: optStr(3000), commonMistakes: optStr(3000),
  evidence: optStr(2000), frequency: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "OCCASIONAL"]), branchId: scope, departmentId: optId, positionId: optId,
  ownerUserId: optId, approverUserId: optId, stepsText: z.string().trim().min(1, "Describa al menos un paso (uno por línea).").max(30000), changeNote: optStr(1000),
});
export const procedureOverrideSchema = z.object({ baseProcedureId: z.string().min(1), branchId: z.string().min(1, "Seleccione la sucursal."), reason: z.string().trim().min(10, "Justifique la excepción (mínimo 10 caracteres).").max(2000) });
export const procedureStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["IN_REVIEW", "APPROVED", "ARCHIVED", "DRAFT"]), reason: z.string().optional() });
