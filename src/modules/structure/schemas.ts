import { z } from "zod";
import { reqStr, optStr, optId, intStr } from "@/lib/zod-helpers";

export const departmentSchema = z.object({
  id: z.string().optional(),
  name: reqStr("El nombre", 120),
  code: optStr(20),
  description: optStr(2000),
  parentId: optId,
  branchId: z.string().min(1, "Seleccione el ámbito."),
});

export const positionSchema = z.object({
  id: z.string().optional(),
  title: reqStr("El nombre del puesto", 120),
  departmentId: optId,
  reportsToId: optId,
  branchId: z.string().min(1, "Seleccione el ámbito."),
  objective: optStr(2000),
  functions: optStr(5000),
  requirements: optStr(5000),
  indicators: optStr(2000),
  authority: optStr(2000),
  headcount: intStr(0, 500),
});

export const responsibilitySchema = z.object({
  id: z.string().optional(),
  positionId: z.string().min(1),
  description: reqStr("La descripción", 1000),
  frequency: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "OCCASIONAL"]),
  evidence: optStr(500),
});

export const snapshotSchema = z.object({ label: reqStr("La etiqueta", 120), branchId: optId });
export const archiveSchema = z.object({ id: z.string().min(1), archived: z.boolean() });

export const quickDepartmentSchema = z.object({ name: reqStr("El nombre", 120), branchId: z.string().min(1, "Seleccione el ámbito.") });
export const quickPositionSchema = z.object({ title: reqStr("El nombre del puesto", 120), branchId: z.string().min(1, "Seleccione el ámbito."), departmentId: optId, reportsToId: optId });

export const addUnderSchema = z.object({
  parentId: optId,
  chartBranchId: z.string().optional().nullable(),
  title: reqStr("El nombre del puesto", 120),
  departmentId: optId,
  employeeId: optId,
  headcount: intStr(1, 500),
});
export const editChartSchema = z.object({ id: z.string().min(1), title: reqStr("El nombre del puesto", 120), departmentId: optId, employeeId: optId, headcount: intStr(0, 500) });
export const moveChartSchema = z.object({ id: z.string().min(1), reportsToId: optId });
export const unassignSchema = z.object({ id: z.string().min(1) });
