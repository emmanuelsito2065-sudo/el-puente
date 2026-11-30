/**
 * Operación administrativa: proveedores y cotizaciones (NO es inventario), activos y mantenimiento,
 * listas de verificación de calidad e incidencias.
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { notify } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { parseDateOnly, parseDateTimeLocal, addDays } from "@/lib/dates";
import { dec, toMoneyString } from "@/lib/money";
import type {
  supplierSchema, supplierContactSchema, supplierEvalSchema, quoteRequestSchema, quoteSchema, awardQuoteSchema, requestStatusSchema,
  assetSchema, maintenanceSchema, maintenanceProgressSchema, maintenancePlanSchema, checklistTemplateSchema, scheduleRunSchema, completeRunSchema, incidentSchema, incidentProgressSchema,
} from "./schemas";

const d = (s: string | null | undefined) => (s ? parseDateOnly(s) : null);

// ---------------------------------------------------------------- Proveedores

export async function saveSupplier(ctx: AuthContext, input: z.infer<typeof supplierSchema>) {
  const branchId = parseBranchField(input.branchId);
  if (input.id) {
    const prev = await db.supplier.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "suppliers:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "suppliers:edit" : "suppliers:create", branchId);
  const data = {
    name: input.name, legalName: input.legalName, rfc: input.rfc, contactName: input.contactName, phone: input.phone, email: input.email, address: input.address, website: input.website,
    offerings: input.offerings, paymentTerms: input.paymentTerms, creditDays: input.creditDays, notes: input.notes, branchId, isActive: input.isActive,
  };
  return db.$transaction(async (tx) => {
    const s = input.id ? await tx.supplier.update({ where: { id: input.id }, data }) : await tx.supplier.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Supplier", entityId: s.id, branchId, after: { name: s.name, isActive: s.isActive } }, tx);
    return { id: s.id };
  });
}

async function loadSupplier(ctx: AuthContext, id: string, perm: string) {
  const s = await db.supplier.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!s) throw new NotFoundError();
  assertWriteScope(ctx, perm, s.branchId);
  return s;
}

export async function addSupplierContact(ctx: AuthContext, input: z.infer<typeof supplierContactSchema>) {
  const s = await loadSupplier(ctx, input.supplierId, "suppliers:edit");
  return db.$transaction(async (tx) => {
    const c = await tx.supplierContact.create({ data: { supplierId: s.id, name: input.name, role: input.role, phone: input.phone, email: input.email } });
    await audit(ctx, { action: "CREATE", entityType: "Supplier", entityId: s.id, branchId: s.branchId, after: { contact: c.name } }, tx);
    return { id: c.id };
  });
}

export async function evaluateSupplier(ctx: AuthContext, input: z.infer<typeof supplierEvalSchema>) {
  const s = await loadSupplier(ctx, input.supplierId, "suppliers:edit");
  return db.$transaction(async (tx) => {
    const e = await tx.supplierEvaluation.create({ data: { supplierId: s.id, evaluatorUserId: ctx.user.id, quality: input.quality, punctuality: input.punctuality, price: input.price, service: input.service, comments: input.comments } });
    await audit(ctx, { action: "EVALUATE", entityType: "Supplier", entityId: s.id, branchId: s.branchId, after: { avg: ((input.quality + input.punctuality + input.price + input.service) / 4).toFixed(2) } }, tx);
    return { id: e.id };
  });
}

export async function saveQuoteRequest(ctx: AuthContext, input: z.infer<typeof quoteRequestSchema>) {
  const branchId = parseBranchField(input.branchId);
  if (input.id) {
    const prev = await db.quoteRequest.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "suppliers:edit", prev.branchId);
    if (prev.status === "AWARDED") throw new AppError("La solicitud ya fue adjudicada.");
  }
  assertWriteScope(ctx, input.id ? "suppliers:edit" : "suppliers:create", branchId);
  const data = { title: input.title, description: input.description, neededBy: d(input.neededBy), branchId };
  return db.$transaction(async (tx) => {
    const r = input.id ? await tx.quoteRequest.update({ where: { id: input.id }, data }) : await tx.quoteRequest.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "QuoteRequest", entityId: r.id, branchId, after: { title: r.title } }, tx);
    return { id: r.id };
  });
}

export async function addQuote(ctx: AuthContext, input: z.infer<typeof quoteSchema>) {
  const s = await db.supplier.findFirst({ where: { id: input.supplierId, organizationId: ctx.orgId } });
  if (!s) throw new AppError("Proveedor inválido.");
  let branchId = s.branchId;
  if (input.requestId) {
    const r = await db.quoteRequest.findFirst({ where: { id: input.requestId, organizationId: ctx.orgId } });
    if (!r) throw new AppError("Solicitud inválida.");
    if (r.status === "AWARDED" || r.status === "CANCELLED") throw new AppError("La solicitud está cerrada.");
    branchId = r.branchId;
  }
  assertWriteScope(ctx, "suppliers:create", branchId);
  const total = dec(input.subtotal).plus(dec(input.taxAmount));
  return db.$transaction(async (tx) => {
    const q = await tx.supplierQuote.create({
      data: {
        requestId: input.requestId, supplierId: s.id, quoteNumber: input.quoteNumber, quoteDate: parseDateOnly(input.quoteDate), validUntil: d(input.validUntil),
        subtotal: toMoneyString(input.subtotal), taxAmount: toMoneyString(input.taxAmount), total: toMoneyString(total), deliveryDays: input.deliveryDays, paymentTerms: input.paymentTerms, notes: input.notes, createdById: ctx.user.id,
      },
    });
    if (input.requestId) await tx.quoteRequest.update({ where: { id: input.requestId }, data: { status: "EVALUATING" } });
    await audit(ctx, { action: "CREATE", entityType: input.requestId ? "QuoteRequest" : "Supplier", entityId: input.requestId ?? s.id, branchId, after: { quoteId: q.id, supplier: s.name, total: q.total } }, tx);
    return { id: q.id };
  });
}

export async function awardQuote(ctx: AuthContext, input: z.infer<typeof awardQuoteSchema>) {
  const r = await db.quoteRequest.findFirst({ where: { id: input.requestId, organizationId: ctx.orgId }, include: { quotes: true } });
  if (!r) throw new NotFoundError();
  assertWriteScope(ctx, "suppliers:approve", r.branchId);
  if (r.status === "AWARDED" || r.status === "CANCELLED") throw new AppError("La solicitud ya está cerrada.");
  if (!r.quotes.some((q) => q.id === input.quoteId)) throw new AppError("La cotización no pertenece a esta solicitud.");
  await db.$transaction(async (tx) => {
    await tx.quoteRequest.update({ where: { id: r.id }, data: { status: "AWARDED", awardedQuoteId: input.quoteId, awardReason: input.reason } });
    await audit(ctx, { action: "APPROVE", entityType: "QuoteRequest", entityId: r.id, branchId: r.branchId, after: { quoteId: input.quoteId }, context: input.reason }, tx);
  });
}

export async function setRequestStatus(ctx: AuthContext, input: z.infer<typeof requestStatusSchema>) {
  const r = await db.quoteRequest.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!r) throw new NotFoundError();
  assertWriteScope(ctx, "suppliers:edit", r.branchId);
  if (r.status === "AWARDED") throw new AppError("La solicitud ya fue adjudicada.");
  await db.$transaction(async (tx) => {
    await tx.quoteRequest.update({ where: { id: r.id }, data: { status: input.status } });
    await audit(ctx, { action: "STATUS", entityType: "QuoteRequest", entityId: r.id, branchId: r.branchId, after: { status: input.status }, context: input.reason }, tx);
  });
}

// ---------------------------------------------------------------- Activos y mantenimiento

export async function saveAsset(ctx: AuthContext, input: z.infer<typeof assetSchema>) {
  if (input.id) {
    const prev = await db.asset.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "maintenance:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "maintenance:edit" : "maintenance:create", input.branchId);
  if (input.responsibleEmployeeId && !(await db.employee.findFirst({ where: { id: input.responsibleEmployeeId, organizationId: ctx.orgId } }))) throw new AppError("Responsable inválido.");
  const data = {
    code: input.code, name: input.name, category: input.category, branchId: input.branchId, location: input.location, description: input.description, brand: input.brand, model: input.model,
    serialNumber: input.serialNumber, acquiredAt: d(input.acquiredAt), acquisitionCost: input.acquisitionCost, responsibleEmployeeId: input.responsibleEmployeeId, status: input.status,
    warrantyUntil: d(input.warrantyUntil), warrantyNotes: input.warrantyNotes, archivedAt: input.status === "RETIRED" ? new Date() : null,
  };
  return db.$transaction(async (tx) => {
    const a = input.id ? await tx.asset.update({ where: { id: input.id }, data }) : await tx.asset.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Asset", entityId: a.id, branchId: a.branchId, after: { code: a.code, name: a.name, status: a.status } }, tx);
    return { id: a.id };
  });
}

export async function saveMaintenance(ctx: AuthContext, input: z.infer<typeof maintenanceSchema>, tz: string) {
  if (input.assetId) {
    const a = await db.asset.findFirst({ where: { id: input.assetId, organizationId: ctx.orgId } });
    if (!a) throw new AppError("Activo inválido.");
    if (a.branchId !== input.branchId) throw new AppError("El activo pertenece a otra sucursal.");
  }
  if (input.id) {
    const prev = await db.maintenanceRequest.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "maintenance:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "maintenance:edit" : "maintenance:create", input.branchId);
  const scheduledAt = input.scheduledAt ? parseDateTimeLocal(input.scheduledAt, tz) : null;
  const data = { title: input.title, description: input.description, branchId: input.branchId, assetId: input.assetId, type: input.type, priority: input.priority, assignedUserId: input.assignedUserId, supplierId: input.supplierId, scheduledAt };
  return db.$transaction(async (tx) => {
    const m = input.id
      ? await tx.maintenanceRequest.update({ where: { id: input.id }, data })
      : await tx.maintenanceRequest.create({ data: { organizationId: ctx.orgId, ...data, status: scheduledAt ? "SCHEDULED" : "REPORTED", reportedById: ctx.user.id } });
    if (!input.id && input.type === "CORRECTIVE" && input.assetId) await tx.asset.update({ where: { id: input.assetId }, data: { status: "NEEDS_ATTENTION" } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "MaintenanceRequest", entityId: m.id, branchId: m.branchId, after: { title: m.title, priority: m.priority } }, tx);
    if (m.assignedUserId && m.assignedUserId !== ctx.user.id) await notify(ctx.orgId, [m.assignedUserId], { type: "MAINTENANCE_ASSIGNED", priority: m.priority === "URGENT" ? "URGENT" : "NORMAL", title: `Mantenimiento asignado: ${m.title}`, link: `/mantenimiento/${m.id}`, dedupeKey: `mnt-assign:${m.id}:${m.assignedUserId}` }, tx);
    return { id: m.id };
  });
}

export async function progressMaintenance(ctx: AuthContext, input: z.infer<typeof maintenanceProgressSchema>, tz: string) {
  const m = await db.maintenanceRequest.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!m) throw new NotFoundError();
  assertWriteScope(ctx, "maintenance:edit", m.branchId);
  if (m.status === "COMPLETED" || m.status === "CANCELLED") throw new AppError("La solicitud ya está cerrada.");
  const completedAt = input.status === "COMPLETED" ? (input.completedAt ? parseDateTimeLocal(input.completedAt, tz) : new Date()) : null;
  if (input.status === "COMPLETED" && !input.result) throw new AppError("Describa el resultado del mantenimiento.");
  await db.$transaction(async (tx) => {
    await tx.maintenanceRequest.update({ where: { id: m.id }, data: { status: input.status, result: input.result ?? m.result, cost: input.cost ?? m.cost, completedAt } });
    if (input.note) await tx.maintenanceLog.create({ data: { requestId: m.id, note: input.note, userId: ctx.user.id } });
    if (m.assetId) {
      const next = input.assetStatus || (input.status === "IN_PROGRESS" ? "UNDER_MAINTENANCE" : input.status === "COMPLETED" ? "OPERATIONAL" : null);
      if (next) await tx.asset.update({ where: { id: m.assetId }, data: { status: next } });
    }
    if (input.status === "COMPLETED" && m.planId) {
      const plan = await tx.maintenancePlan.findUnique({ where: { id: m.planId } });
      if (plan) await tx.maintenancePlan.update({ where: { id: plan.id }, data: { nextDueAt: addDays(parseDateOnly(new Date().toISOString().slice(0, 10)), plan.frequencyDays) } });
    }
    await audit(ctx, { action: "STATUS", entityType: "MaintenanceRequest", entityId: m.id, branchId: m.branchId, before: { status: m.status }, after: { status: input.status, cost: input.cost }, context: input.note ?? undefined }, tx);
  });
}

export async function saveMaintenancePlan(ctx: AuthContext, input: z.infer<typeof maintenancePlanSchema>) {
  const a = await db.asset.findFirst({ where: { id: input.assetId, organizationId: ctx.orgId } });
  if (!a) throw new NotFoundError();
  assertWriteScope(ctx, "maintenance:create", a.branchId);
  return db.$transaction(async (tx) => {
    const p = await tx.maintenancePlan.create({ data: { organizationId: ctx.orgId, assetId: a.id, title: input.title, frequencyDays: input.frequencyDays, nextDueAt: parseDateOnly(input.nextDueAt) } });
    await audit(ctx, { action: "CREATE", entityType: "Asset", entityId: a.id, branchId: a.branchId, after: { plan: p.title, every: p.frequencyDays } }, tx);
    return { id: p.id };
  });
}

/** Genera solicitudes preventivas para planes vencidos (usado por el worker). Idempotente. */
export async function generatePreventiveRequests(now = new Date()) {
  const due = await db.maintenancePlan.findMany({ where: { isActive: true, nextDueAt: { lte: now } }, include: { asset: true, requests: { where: { status: { in: ["REPORTED", "SCHEDULED", "IN_PROGRESS"] } } } } });
  let created = 0;
  for (const p of due) {
    if (p.requests.length) continue; // ya existe una solicitud abierta para este plan
    await db.$transaction(async (tx) => {
      const m = await tx.maintenanceRequest.create({ data: { organizationId: p.organizationId, branchId: p.asset.branchId, assetId: p.assetId, planId: p.id, title: `Preventivo: ${p.title}`, type: "PREVENTIVE", priority: "MEDIUM", status: "REPORTED", description: `Generado automáticamente por el plan cada ${p.frequencyDays} días.` } });
      await tx.auditLog.create({ data: { organizationId: p.organizationId, action: "CREATE", entityType: "MaintenanceRequest", entityId: m.id, branchId: p.asset.branchId, userName: "Sistema", context: "Plan preventivo vencido" } });
    });
    created++;
  }
  return created;
}

// ---------------------------------------------------------------- Calidad

export async function saveChecklistTemplate(ctx: AuthContext, input: z.infer<typeof checklistTemplateSchema>) {
  const branchId = parseBranchField(input.branchId);
  const lines = input.itemsText.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new AppError("Agregue al menos un punto de verificación.");
  if (input.id) {
    const prev = await db.checklistTemplate.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "quality:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "quality:edit" : "quality:create", branchId);
  return db.$transaction(async (tx) => {
    const data = { name: input.name, area: input.area, description: input.description, branchId, frequency: input.frequency, isActive: input.isActive };
    const t = input.id ? await tx.checklistTemplate.update({ where: { id: input.id }, data }) : await tx.checklistTemplate.create({ data: { organizationId: ctx.orgId, ...data } });
    const existing = await tx.checklistTemplateItem.findMany({ where: { templateId: t.id }, include: { _count: { select: { results: true } } } });
    // Los puntos ya utilizados en revisiones se conservan; solo se agregan/eliminan los no usados
    for (const e of existing) if (!lines.includes(e.text) && e._count.results === 0) await tx.checklistTemplateItem.delete({ where: { id: e.id } });
    for (const [i, text] of lines.entries()) {
      const found = existing.find((e) => e.text === text);
      if (found) await tx.checklistTemplateItem.update({ where: { id: found.id }, data: { sortOrder: i } });
      else await tx.checklistTemplateItem.create({ data: { templateId: t.id, text, sortOrder: i } });
    }
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "ChecklistTemplate", entityId: t.id, branchId, after: { name: t.name, items: lines.length } }, tx);
    return { id: t.id };
  });
}

export async function scheduleRun(ctx: AuthContext, input: z.infer<typeof scheduleRunSchema>) {
  const t = await db.checklistTemplate.findFirst({ where: { id: input.templateId, organizationId: ctx.orgId, isActive: true } });
  if (!t) throw new AppError("Lista inválida.");
  if (t.branchId && t.branchId !== input.branchId) throw new AppError("La lista pertenece a otra sucursal.");
  assertWriteScope(ctx, "quality:create", input.branchId);
  return db.$transaction(async (tx) => {
    const r = await tx.checklistRun.create({ data: { templateId: t.id, branchId: input.branchId, scheduledFor: parseDateOnly(input.scheduledFor), assignedUserId: input.assignedUserId } });
    await audit(ctx, { action: "CREATE", entityType: "ChecklistRun", entityId: r.id, branchId: input.branchId, after: { template: t.name, date: input.scheduledFor } }, tx);
    if (r.assignedUserId) await notify(ctx.orgId, [r.assignedUserId], { type: "CHECKLIST_ASSIGNED", title: `Revisión asignada: ${t.name}`, link: `/calidad/revisiones/${r.id}` }, tx);
    return { id: r.id };
  });
}

export async function completeRun(ctx: AuthContext, input: z.infer<typeof completeRunSchema>) {
  const r = await db.checklistRun.findFirst({ where: { id: input.id, template: { organizationId: ctx.orgId } }, include: { template: { include: { items: true } } } });
  if (!r) throw new NotFoundError();
  assertWriteScope(ctx, "quality:edit", r.branchId);
  if (r.status !== "PENDING") throw new AppError("La revisión ya fue completada o cancelada.");
  const items = r.template.items;
  const missing = items.filter((i) => i.required && !input.results[i.id]);
  if (missing.length) throw new AppError(`Faltan ${missing.length} punto(s) obligatorios por evaluar.`);
  const evaluated = items.filter((i) => input.results[i.id] && input.results[i.id] !== "NA");
  const passed = evaluated.filter((i) => input.results[i.id] === "PASS").length;
  const score = evaluated.length ? ((passed / evaluated.length) * 100).toFixed(2) : null;
  const failed = items.filter((i) => input.results[i.id] === "FAIL");
  await db.$transaction(async (tx) => {
    await tx.checklistRunItem.createMany({ data: items.filter((i) => input.results[i.id]).map((i) => ({ runId: r.id, itemId: i.id, result: input.results[i.id]!, comment: input.comments?.[i.id] || null })) });
    await tx.checklistRun.update({ where: { id: r.id }, data: { status: "COMPLETED", completedAt: new Date(), completedById: ctx.user.id, score, notes: input.notes } });
    if (input.createIncidents && failed.length) {
      await tx.incident.create({
        data: {
          organizationId: ctx.orgId, branchId: r.branchId, checklistRunId: r.id, title: `Incumplimientos en «${r.template.name}»`, type: "QUALITY", severity: failed.length > 3 ? "HIGH" : "MEDIUM",
          description: failed.map((f) => `• ${f.text}${input.comments?.[f.id] ? `: ${input.comments[f.id]}` : ""}`).join("\n"), occurredAt: new Date(), reportedById: ctx.user.id,
        },
      });
    }
    await audit(ctx, { action: "COMPLETE", entityType: "ChecklistRun", entityId: r.id, branchId: r.branchId, after: { score, failed: failed.length } }, tx);
  });
}

export async function saveIncident(ctx: AuthContext, input: z.infer<typeof incidentSchema>, tz: string) {
  if (input.id) {
    const prev = await db.incident.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "quality:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "quality:edit" : "quality:create", input.branchId);
  const data = { title: input.title, description: input.description, branchId: input.branchId, type: input.type, severity: input.severity, occurredAt: parseDateTimeLocal(input.occurredAt, tz), assignedUserId: input.assignedUserId, correctiveAction: input.correctiveAction };
  return db.$transaction(async (tx) => {
    const i = input.id ? await tx.incident.update({ where: { id: input.id }, data }) : await tx.incident.create({ data: { organizationId: ctx.orgId, ...data, reportedById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Incident", entityId: i.id, branchId: i.branchId, after: { title: i.title, severity: i.severity } }, tx);
    if (i.assignedUserId && i.assignedUserId !== ctx.user.id) await notify(ctx.orgId, [i.assignedUserId], { type: "INCIDENT_ASSIGNED", priority: i.severity === "CRITICAL" ? "URGENT" : i.severity === "HIGH" ? "HIGH" : "NORMAL", title: `Incidencia asignada: ${i.title}`, link: `/calidad/incidencias/${i.id}`, dedupeKey: `inc:${i.id}:${i.assignedUserId}` }, tx);
    return { id: i.id };
  });
}

export async function progressIncident(ctx: AuthContext, input: z.infer<typeof incidentProgressSchema>) {
  const i = await db.incident.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!i) throw new NotFoundError();
  assertWriteScope(ctx, input.status === "CLOSED" ? "quality:approve" : "quality:edit", i.branchId);
  if (i.status === "CLOSED") throw new AppError("La incidencia ya está cerrada.");
  if (input.status === "CLOSED" && !(input.correctiveAction || i.correctiveAction)) throw new AppError("Registre la acción correctiva antes de cerrar.");
  if (input.status === "CLOSED" && !input.closingNotes) throw new AppError("Agregue notas de cierre.");
  await db.$transaction(async (tx) => {
    await tx.incident.update({ where: { id: i.id }, data: { status: input.status, correctiveAction: input.correctiveAction ?? i.correctiveAction, ...(input.status === "CLOSED" ? { closedAt: new Date(), closedById: ctx.user.id, closingNotes: input.closingNotes } : {}) } });
    await audit(ctx, { action: "STATUS", entityType: "Incident", entityId: i.id, branchId: i.branchId, before: { status: i.status }, after: { status: input.status }, context: input.closingNotes ?? undefined }, tx);
  });
}
