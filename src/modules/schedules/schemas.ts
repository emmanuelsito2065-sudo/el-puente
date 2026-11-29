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
