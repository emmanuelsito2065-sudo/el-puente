import { z } from "zod";
import { reqStr, optStr, optId, optDate, dateStr, reqId, boolish } from "@/lib/zod-helpers";

export const PLAN_DURATIONS = ["1M", "2M", "3M"] as const;

export const trainingPlanSchema = z.object({
  employeeId: reqId("Elija al colaborador."),
  trainerEmployeeId: optId,
  startDate: dateStr,
  duration: z.enum(PLAN_DURATIONS),
  goal: optStr(2000),
});

export const planItemSchema = z.object({
  id: z.string().optional(),
  planId: z.string().min(1),
  title: reqStr("El tema", 300),
  week: z.coerce.number().int().min(1).max(13),
  notes: optStr(2000),
});

export const toggleItemSchema = z.object({ id: z.string().min(1), done: z.boolean() });
export const idSchema = z.object({ id: z.string().min(1) });

export const planEvaluationSchema = z.object({
  id: z.string().min(1),
  finalResult: z.enum(["PASS", "EXTEND", "FAIL"]),
  finalNotes: reqStr("Las observaciones de la evaluación", 5000),
  newEndDate: optDate,
});

export const planTrainerSchema = z.object({ id: z.string().min(1), trainerEmployeeId: optId, goal: optStr(2000) });

export const MATERIAL_KINDS = ["MANUAL", "VIDEO", "IMAGE", "DOCUMENT", "LINK", "PROCEDURE"] as const;
export const materialSchema = z.object({
  id: z.string().optional(),
  positionId: reqId("Elija el puesto."),
  title: reqStr("El título", 200),
  description: optStr(3000),
  kind: z.enum(MATERIAL_KINDS),
  audience: z.enum(["EMPLOYEE", "TRAINER"]),
  url: z.string().trim().max(1000).optional().nullable()
    .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Escriba un enlace completo que empiece con https://")
    .transform((v) => (v ? v : null)),
  procedureId: optId,
  archived: boolish.optional(),
});
