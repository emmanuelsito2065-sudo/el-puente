/**
 * Marketing (planeación de campañas; no es plataforma de anuncios ni tienda) y
 * procedimientos versionados con herencia corporativa y excepciones autorizadas por sucursal.
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, authorize } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { notify } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { uploadDocument } from "@/server/services/documents";
import { parseDateOnly } from "@/lib/dates";
import type { campaignSchema, commercialDateSchema, procedureSchema, procedureOverrideSchema, procedureStatusSchema } from "./schemas";

export async function saveCampaign(ctx: AuthContext, input: z.infer<typeof campaignSchema>) {
  const branchId = parseBranchField(input.branchId);
  if (parseDateOnly(input.endDate) < parseDateOnly(input.startDate)) throw new AppError("La fecha final debe ser posterior a la inicial.");
  if (input.id) {
    const prev = await db.campaign.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "marketing:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "marketing:edit" : "marketing:create", branchId);
  const data = {
    name: input.name, type: input.type, objective: input.objective, audience: input.audience, message: input.message, channels: input.channels, budget: input.budget,
    startDate: parseDateOnly(input.startDate), endDate: parseDateOnly(input.endDate), ownerUserId: input.ownerUserId ?? ctx.user.id, branchId, status: input.status, kpis: input.kpis, results: input.results,
  };
  return db.$transaction(async (tx) => {
    const c = input.id ? await tx.campaign.update({ where: { id: input.id }, data }) : await tx.campaign.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Campaign", entityId: c.id, branchId, after: { name: c.name, status: c.status, budget: c.budget } }, tx);
    return { id: c.id };
  });
}

export async function saveCommercialDate(ctx: AuthContext, input: z.infer<typeof commercialDateSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, input.id ? "marketing:edit" : "marketing:create", branchId);
  return db.$transaction(async (tx) => {
    const data = { name: input.name, date: parseDateOnly(input.date), notes: input.notes, branchId };
    const c = input.id ? await tx.commercialDate.update({ where: { id: input.id }, data }) : await tx.commercialDate.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "CommercialDate", entityId: c.id, branchId, after: { name: c.name } }, tx);
    return { id: c.id };
  });
}

// ---------------------------------------------------------------- Procedimientos

export function parseSteps(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line, i) => {
    const [instruction, responsible, evidence] = line.split("|").map((s) => s.trim());
    return { order: i + 1, instruction: instruction!, responsible: responsible || undefined, evidence: evidence || undefined };
  });
}

export function stepsToText(steps: unknown) {
  if (!Array.isArray(steps)) return "";
  return steps
    .map((s: { instruction?: string; responsible?: string; evidence?: string }) => {
      const parts = [s.instruction ?? "", s.responsible ?? "", s.evidence ?? ""];
      while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
      return parts.join(" | ");
    })
    .join("\n");
}

function snapshot(p: { title: string; kind: string; objective: string; scope: string | null; resources: string | null; evidence: string | null; expectedResult: string | null; commonMistakes: string | null; frequency: string; steps: Prisma.JsonValue; departmentId: string | null; positionId: string | null }) {
  return { title: p.title, kind: p.kind, objective: p.objective, scope: p.scope, resources: p.resources, evidence: p.evidence, expectedResult: p.expectedResult, commonMistakes: p.commonMistakes, frequency: p.frequency, steps: p.steps, departmentId: p.departmentId, positionId: p.positionId };
}

export async function saveProcedure(ctx: AuthContext, input: z.infer<typeof procedureSchema>) {
  const branchId = parseBranchField(input.branchId);
  const steps = parseSteps(input.stepsText);
  if (!steps.length) throw new AppError("Describa al menos un paso.");
  const data = {
    code: input.code, title: input.title, kind: input.kind, objective: input.objective, scope: input.scope, resources: input.resources, evidence: input.evidence, expectedResult: input.expectedResult, commonMistakes: input.commonMistakes, frequency: input.frequency,
    departmentId: input.departmentId, positionId: input.positionId, ownerUserId: input.ownerUserId ?? ctx.user.id, approverUserId: input.approverUserId, steps: steps as unknown as Prisma.InputJsonValue,
  };
  if (!input.id) {
    assertWriteScope(ctx, "procedures:create", branchId);
    if (!branchId && (await db.procedure.findFirst({ where: { organizationId: ctx.orgId, code: input.code, branchId: null } }))) throw new AppError("Ya existe un procedimiento corporativo con esa clave.", 400, { code: ["Clave duplicada"] });
    return db.$transaction(async (tx) => {
      const p = await tx.procedure.create({ data: { organizationId: ctx.orgId, branchId, ...data, createdById: ctx.user.id } });
      await tx.procedureVersion.create({ data: { procedureId: p.id, version: 1, snapshot: snapshot(p), changeNote: input.changeNote ?? "Versión inicial", createdById: ctx.user.id } });
      await audit(ctx, { action: "CREATE", entityType: "Procedure", entityId: p.id, branchId, after: { code: p.code, title: p.title } }, tx);
      return { id: p.id };
    });
  }
  const prev = await db.procedure.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!prev) throw new NotFoundError();
  assertWriteScope(ctx, "procedures:edit", prev.branchId);
  if (prev.status === "ARCHIVED") throw new AppError("Restaure el procedimiento para editarlo.");
  return db.$transaction(async (tx) => {
    const version = prev.currentVersion + 1;
    // Una edición crea nueva versión y regresa a borrador hasta su aprobación; las versiones anteriores se conservan
    const p = await tx.procedure.update({ where: { id: prev.id }, data: { ...data, code: prev.code, currentVersion: version, status: "DRAFT", approvedAt: null } });
    await tx.procedureVersion.create({ data: { procedureId: p.id, version, snapshot: snapshot(p), changeNote: input.changeNote, createdById: ctx.user.id } });
    await audit(ctx, { action: "UPDATE", entityType: "Procedure", entityId: p.id, branchId: p.branchId, after: { version, title: p.title }, context: input.changeNote ?? undefined }, tx);
    return { id: p.id };
  });
}

/** Excepción autorizada: copia del procedimiento corporativo para una sucursal, que deja de heredar cambios. */
export async function createOverride(ctx: AuthContext, input: z.infer<typeof procedureOverrideSchema>) {
  const base = await db.procedure.findFirst({ where: { id: input.baseProcedureId, organizationId: ctx.orgId, branchId: null } });
  if (!base) throw new AppError("Solo se crean excepciones de procedimientos corporativos.");
  authorize(ctx, "procedures:override", input.branchId);
  if (await db.procedure.findFirst({ where: { baseProcedureId: base.id, branchId: input.branchId } })) throw new AppError("Esa sucursal ya tiene una excepción de este procedimiento.");
  return db.$transaction(async (tx) => {
    const p = await tx.procedure.create({
      data: {
        organizationId: ctx.orgId, branchId: input.branchId, baseProcedureId: base.id, code: base.code, title: base.title, kind: base.kind, objective: base.objective, scope: base.scope,
        resources: base.resources, evidence: base.evidence, expectedResult: base.expectedResult, commonMistakes: base.commonMistakes, frequency: base.frequency, steps: base.steps as Prisma.InputJsonValue, departmentId: base.departmentId, positionId: base.positionId,
        ownerUserId: ctx.user.id, approverUserId: base.approverUserId, overrideReason: input.reason, createdById: ctx.user.id,
      },
    });
    await tx.procedureVersion.create({ data: { procedureId: p.id, version: 1, snapshot: snapshot(p), changeNote: `Excepción de sucursal basada en v${base.currentVersion} corporativa: ${input.reason}`, createdById: ctx.user.id } });
    await audit(ctx, { action: "OVERRIDE", entityType: "Procedure", entityId: p.id, branchId: input.branchId, after: { base: base.id, baseVersion: base.currentVersion }, context: input.reason }, tx);
    return { id: p.id };
  });
}

export async function setProcedureStatus(ctx: AuthContext, input: z.infer<typeof procedureStatusSchema>) {
  const p = await db.procedure.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!p) throw new NotFoundError();
  const perm = input.status === "APPROVED" ? "procedures:approve" : input.status === "ARCHIVED" ? "procedures:archive" : "procedures:edit";
  assertWriteScope(ctx, perm, p.branchId);
  if (input.status === "APPROVED") {
    if (p.status === "APPROVED") throw new AppError("Ya está aprobado.");
    const last = await db.procedureVersion.findUnique({ where: { procedureId_version: { procedureId: p.id, version: p.currentVersion } } });
    if (last?.createdById === ctx.user.id) throw new ForbiddenError("La versión debe aprobarla una persona distinta a quien la redactó.");
  }
  await db.$transaction(async (tx) => {
    await tx.procedure.update({ where: { id: p.id }, data: { status: input.status, ...(input.status === "APPROVED" ? { approvedAt: new Date() } : {}) } });
    if (input.status === "APPROVED") await tx.procedureVersion.update({ where: { procedureId_version: { procedureId: p.id, version: p.currentVersion } }, data: { approvedById: ctx.user.id } });
    await audit(ctx, { action: input.status === "APPROVED" ? "APPROVE" : "STATUS", entityType: "Procedure", entityId: p.id, branchId: p.branchId, after: { status: input.status, version: p.currentVersion }, context: input.reason }, tx);
    if (input.status === "IN_REVIEW" && p.approverUserId) await notify(ctx.orgId, [p.approverUserId], { type: "PROCEDURE_REVIEW", title: `Procedimiento por aprobar: ${p.code} ${p.title}`, link: `/procedimientos/${p.id}` }, tx);
    if (input.status === "APPROVED" && p.branchId === null) {
      // Avisar a las sucursales con excepción que el corporativo cambió (sus excepciones se conservan)
      const overrides = await tx.procedure.findMany({ where: { baseProcedureId: p.id }, select: { ownerUserId: true, id: true } });
      await notify(ctx.orgId, overrides.map((o) => o.ownerUserId), { type: "PROCEDURE_BASE_CHANGED", title: `El procedimiento corporativo ${p.code} se actualizó (v${p.currentVersion}). Su excepción se conserva; revísela.`, link: `/procedimientos/${p.id}` }, tx);
    }
  });
}

/** Foto de un paso del procedimiento (paso a paso con imágenes). */
export async function attachStepImage(ctx: AuthContext, procedureId: string, order: number, file: File) {
  const p = await db.procedure.findFirst({ where: { id: procedureId, organizationId: ctx.orgId } });
  if (!p) throw new NotFoundError();
  assertWriteScope(ctx, "procedures:edit", p.branchId);
  const steps = Array.isArray(p.steps) ? p.steps : [];
  if (!Number.isInteger(order) || order < 1 || order > steps.length) throw new AppError("Paso inválido.");
  await db.$transaction(async (tx) => {
    await uploadDocument(ctx, ctx.orgId, {
      file, title: `${p.code} — foto del paso ${order}`, branchId: p.branchId, visibility: "INTERNAL", ownerModule: "procedures",
      links: [{ entityType: "Procedure", entityId: p.id, role: `STEP_${order}` }], allowedExt: ["png", "jpg", "jpeg", "webp"], writePermission: "procedures:edit",
    }, tx);
    await audit(ctx, { action: "UPDATE", entityType: "Procedure", entityId: p.id, branchId: p.branchId, context: `Foto agregada al paso ${order}` }, tx);
  });
}
