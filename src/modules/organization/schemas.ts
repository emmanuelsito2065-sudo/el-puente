import { z } from "zod";
import { reqStr, optStr, optDate, emailOpt, phoneOpt, rfcOpt, optId } from "@/lib/zod-helpers";

/** Partes que pueden copiarse de una sucursal modelo al crear una nueva. */
export const TEMPLATE_PARTS = ["SETTINGS", "STRUCTURE", "SHIFTS", "CHECKLISTS", "PROCEDURES"] as const;

export const organizationSchema = z.object({
  name: reqStr("El nombre comercial"),
  legalName: optStr(200),
  rfc: rfcOpt,
  taxRegime: optStr(200),
  address: optStr(500),
  phone: phoneOpt,
  email: emailOpt,
  website: optStr(200),
  timezone: reqStr("La zona horaria", 60),
  adminHours: optStr(200),
});

export const branchSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,20}$/, "Código de 2 a 20 caracteres (letras, números, guion)."),
  name: reqStr("El nombre"),
  address: optStr(500),
  phone: phoneOpt,
  email: emailOpt,
  openedAt: optDate,
  timezone: optStr(60),
  adminHours: optStr(200),
  managerEmployeeId: optId,
  notes: optStr(2000),
  /** Solo al crear: sucursal modelo de la que se copia configuración y estructura (nunca datos operativos). */
  templateBranchId: optId,
  copy: z.array(z.enum(TEMPLATE_PARTS)).default([]),
});

export const branchStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]),
  reason: z.string().trim().max(1000).optional(),
});

export const logoTargetSchema = z.object({ branchId: z.string().trim().optional().nullable().transform((v) => (v ? v : null)) });
