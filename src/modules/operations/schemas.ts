import { z } from "zod";
import { reqStr, optStr, optId, dateStr, optDate, optMoney, optDateTime, dateTimeStr, emailOpt, phoneOpt, rfcOpt, intStr, boolish, moneyStr, reqId } from "@/lib/zod-helpers";

const scope = z.string().min(1, "Seleccione el ámbito.");

// ---------------------------------------------------------------- Proveedores
export const supplierSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 200), legalName: optStr(200), rfc: rfcOpt, contactName: optStr(150), phone: phoneOpt, email: emailOpt,
  address: optStr(500), website: optStr(200), offerings: optStr(3000), paymentTerms: optStr(500), creditDays: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v === "" || v === null || v === undefined ? null : Number(v))).pipe(z.number().int().min(0).max(365).nullable()),
  notes: optStr(2000), branchId: scope, isActive: boolish,
});
export const supplierContactSchema = z.object({ supplierId: z.string().min(1), name: reqStr("El nombre", 150), role: optStr(100), phone: phoneOpt, email: emailOpt });
export const supplierEvalSchema = z.object({ supplierId: z.string().min(1), quality: intStr(1, 5), punctuality: intStr(1, 5), price: intStr(1, 5), service: intStr(1, 5), comments: optStr(2000) });
export const quoteRequestSchema = z.object({ id: z.string().optional(), title: reqStr("El título", 200), description: optStr(3000), neededBy: optDate, branchId: scope });
export const quoteSchema = z.object({
  requestId: optId, supplierId: reqId("Seleccione el proveedor."), quoteNumber: optStr(60), quoteDate: dateStr, validUntil: optDate,
  subtotal: moneyStr, taxAmount: moneyStr, deliveryDays: z.union([z.string(), z.number()]).optional().nullable().transform((v) => (v === "" || v == null ? null : Number(v))), paymentTerms: optStr(300), notes: optStr(2000),
});
export const awardQuoteSchema = z.object({ requestId: z.string().min(1), quoteId: z.string().min(1), reason: z.string().trim().min(5, "Justifique la selección.").max(2000) });
export const requestStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["OPEN", "EVALUATING", "CANCELLED"]), reason: z.string().optional() });

// ---------------------------------------------------------------- Activos y mantenimiento
export const ASSET_CATEGORIES = ["REFRIGERATION", "SECURITY", "LIGHTING", "HVAC", "VENTILATION", "ELECTRICAL", "PLUMBING", "FURNITURE", "OFFICE_EQUIPMENT", "OTHER"] as const;
export const assetSchema = z.object({
  id: z.string().optional(), code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/, "Código de 2 a 30 caracteres (letras, números, guion)."), name: reqStr("El nombre", 150),
  category: z.enum(ASSET_CATEGORIES), branchId: reqId("Seleccione la sucursal."), location: optStr(200), description: optStr(2000), brand: optStr(100), model: optStr(100), serialNumber: optStr(100),
  acquiredAt: optDate, acquisitionCost: optMoney, responsibleEmployeeId: optId, status: z.enum(["OPERATIONAL", "NEEDS_ATTENTION", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "RETIRED"]),
  warrantyUntil: optDate, warrantyNotes: optStr(1000),
});
export const maintenanceSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 200), description: optStr(3000), branchId: reqId("Seleccione la sucursal."), assetId: optId,
  type: z.enum(["PREVENTIVE", "CORRECTIVE"]), priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]), assignedUserId: optId, supplierId: optId, scheduledAt: optDateTime,
});
export const maintenanceProgressSchema = z.object({
  id: z.string().min(1), status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]), note: optStr(2000), result: optStr(3000), cost: optMoney,
  completedAt: optDateTime, assetStatus: z.enum(["OPERATIONAL", "NEEDS_ATTENTION", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "RETIRED", ""]).optional(),
});
export const maintenancePlanSchema = z.object({ assetId: z.string().min(1), title: reqStr("El título", 200), frequencyDays: intStr(1, 3650), nextDueAt: dateStr });

// ---------------------------------------------------------------- Calidad
export const checklistTemplateSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 150), area: optStr(100), description: optStr(2000), branchId: scope,
  frequency: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "OCCASIONAL"]), isActive: boolish,
  itemsText: z.string().trim().min(1, "Agregue al menos un punto de verificación (uno por línea).").max(10000),
});
export const scheduleRunSchema = z.object({ templateId: z.string().min(1), branchId: reqId("Seleccione la sucursal."), scheduledFor: dateStr, assignedUserId: optId });
export const completeRunSchema = z.object({ id: z.string().min(1), results: z.record(z.string(), z.enum(["PASS", "FAIL", "NA"])), comments: z.record(z.string(), z.string()).optional(), notes: optStr(3000), createIncidents: boolish });
export const incidentSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 200), description: reqStr("La descripción", 5000), branchId: reqId("Seleccione la sucursal."),
  type: z.enum(["SAFETY", "QUALITY", "SECURITY", "CUSTOMER", "EMPLOYEE", "FACILITY", "OTHER"]), severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  occurredAt: dateTimeStr, assignedUserId: optId, correctiveAction: optStr(3000),
});
export const incidentProgressSchema = z.object({ id: z.string().min(1), status: z.enum(["OPEN", "INVESTIGATING", "ACTION_PENDING", "CLOSED"]), correctiveAction: optStr(3000), closingNotes: optStr(3000) });
