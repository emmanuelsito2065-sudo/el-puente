import { z } from "zod";
import { reqStr, optStr, optId, dateStr, timeStr, intStr, boolish, reqId } from "@/lib/zod-helpers";

export const shiftSchema = z.object({
  id: z.string().optional(),
  name: reqStr("El nombre", 80),
  branchId: z.string().min(1, "Seleccione el ámbito."),
  startTime: timeStr,
  endTime: timeStr,
  breakMinutes: intStr(0, 240),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido.").default("#2563EB"),
});

export const assignmentSchema = z.object({
  id: z.string().optional(),
  employeeId: reqId("Seleccione el empleado."),
  date: dateStr,
  shiftId: optId,
  startTime: z.string().optional().nullable(),
  endTime: z.string().optional().nullable(),
  breakMinutes: z.string().optional().nullable(),
  isSupervisor: boolish,
  notes: optStr(500),
});

export const bulkAssignSchema = z.object({
  employeeIds: z.array(z.string()).min(1, "Seleccione al menos un empleado."),
  shiftId: reqId("Seleccione el turno."),
  from: dateStr,
  to: dateStr,
  weekdays: z.array(z.string()).min(1, "Seleccione al menos un día."),
});

export const cancelAssignmentSchema = z.object({ id: z.string().min(1), reason: z.string().trim().max(500).optional() });

export const dayOffSchema = z.object({
  employeeId: reqId("Seleccione el empleado."),
  startDate: dateStr,
  endDate: dateStr,
  type: z.enum(["REST", "VACATION", "SICK", "PERMIT", "HOLIDAY"]),
  notes: optStr(1000),
});

export const decideDayOffSchema = z.object({ id: z.string().min(1), status: z.enum(["APPROVED", "REJECTED"]), reason: z.string().optional() });

export const SHIFT_KINDS = ["NORMAL", "SPLIT", "SUPPORT"] as const;

/** Plantilla de turno: corrido, partido (dos bloques) o de apoyo. */
export const shiftTemplateSchema = z.object({
  id: z.string().optional(),
  name: reqStr("El nombre", 80),
  branchId: z.string().min(1, "Seleccione la sucursal."),
  kind: z.enum(SHIFT_KINDS).default("NORMAL"),
  startTime: timeStr,
  endTime: timeStr,
  secondStartTime: z.string().optional().nullable().transform((v) => (v ? v : null)),
  secondEndTime: z.string().optional().nullable().transform((v) => (v ? v : null)),
  breakMinutes: intStr(0, 240),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido.").default("#2563EB"),
});

/** Un clic en la cuadrícula: poner turno, descanso o dejar vacío. */
export const cellSchema = z.object({
  employeeId: reqId("Falta la persona."),
  date: dateStr,
  op: z.enum(["SHIFT", "REST", "CLEAR"]),
  shiftId: optId,
  coversEmployeeId: optId,
});

export const copyWeekSchema = z.object({ branchId: reqId("Elija una sucursal."), from: dateStr, to: dateStr });
export const planMonthSchema = z.object({ branchId: reqId("Elija una sucursal."), baseWeek: dateStr, month: z.string().regex(/^\d{4}-\d{2}$/, "Mes inválido."), rotate: boolish });
export const branchHoursSchema = z.object({
  branchId: reqId("Elija una sucursal."),
  openTime: timeStr,
  closeTime: timeStr,
  middayTime: timeStr,
  minStaff: intStr(1, 50),
});
export const coverageRuleSchema = z.object({
  id: z.string().optional(),
  branchId: reqId("Elija una sucursal."),
  name: reqStr("El nombre del grupo", 80),
  positionIds: z.union([z.array(z.string()), z.string()]).transform((v) => (Array.isArray(v) ? v : v ? [v] : [])).pipe(z.array(z.string()).min(1, "Elija al menos un puesto.")),
  minMorning: intStr(0, 50),
  minAfternoon: intStr(0, 50),
});
export const branchOnlySchema = z.object({ branchId: reqId("Elija una sucursal.") });
export const ruleIdSchema = z.object({ id: z.string().min(1) });
