import { z } from "zod";
import { reqStr, optStr, optId, dateStr, optDate, optMoney, emailOpt, phoneOpt, rfcOpt, curpOpt, nssOpt, reqId } from "@/lib/zod-helpers";

export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "TEMPORARY", "PROBATION", "CONTRACTOR", "INTERN"] as const;
export const PAY_PERIODS = ["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"] as const;

const base = {
  firstName: reqStr("El nombre", 80),
  lastName: reqStr("El primer apellido", 80),
  secondLastName: optStr(80),
  employeeNumber: optStr(30),
  birthDate: optDate,
  email: emailOpt,
  phone: phoneOpt,
  address: optStr(500),
  emergencyContactName: optStr(120),
  emergencyContactPhone: phoneOpt,
  emergencyRelation: optStr(60),
  rfc: rfcOpt,
  curp: curpOpt,
  nss: nssOpt,
  branchId: reqId("Seleccione la sucursal."),
  departmentId: optId,
  positionId: optId,
  managerId: optId,
  hireDate: dateStr,
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salary: optMoney,
  payPeriod: z.enum(PAY_PERIODS).optional().nullable().or(z.literal("").transform(() => null)),
  scheduleNotes: optStr(500),
};

export const createEmployeeSchema = z.object({ ...base, applicationId: optId });

export const updateEmployeeSchema = z.object({
  id: z.string().min(1),
  ...base,
  changeReason: optStr(500),
});

export const terminateSchema = z.object({
  id: z.string().min(1),
  terminationDate: dateStr,
  reason: reqStr("El motivo", 1000),
});

export const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["ACTIVE", "ON_LEAVE", "SUSPENDED"]),
  reason: z.string().trim().min(3, "Indique el motivo.").max(1000),
});

export const historyEventSchema = z.object({
  employeeId: z.string().min(1),
  type: z.enum(["INCIDENT", "RECOGNITION", "NOTE"]),
  effectiveDate: dateStr,
  description: reqStr("La descripción", 2000),
});

export const trainingSchema = z.object({
  employeeId: z.string().min(1),
  name: reqStr("El nombre de la capacitación", 200),
  provider: optStr(200),
  startedAt: optDate,
  completedAt: optDate,
  hours: z.string().trim().optional().nullable().refine((v) => !v || /^\d{1,4}(\.\d{1,2})?$/.test(v), "Horas inválidas.").transform((v) => v || null),
  notes: optStr(1000),
});
