/** Estrategia y dirección: FODA, PESTEL, objetivos SMART con avance, planes de acción y riesgos. */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { notify } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { parseDateOnly } from "@/lib/dates";
import { dec } from "@/lib/money";
import type { analysisSchema, swotItemSchema, pestelFactorSchema, objectiveSchema, progressSchema, actionPlanSchema, riskSchema } from "./schemas";

const d = (s: string | null | undefined) => (s ? parseDateOnly(s) : null);

/** En actualizaciones valida el ámbito del registro existente (no solo el nuevo). */
async function assertExisting(ctx: AuthContext, model: "swotAnalysis" | "pestelAnalysis" | "strategicObjective" | "actionPlan" | "risk", id: string | undefined) {
  if (!id) return;
  const where = { where: { id, organizationId: ctx.orgId }, select: { branchId: true } };
  const r = model === "swotAnalysis" ? await db.swotAnalysis.findFirst(where)
    : model === "pestelAnalysis" ? await db.pestelAnalysis.findFirst(where)
    : model === "strategicObjective" ? await db.strategicObjective.findFirst(where)
    : model === "actionPlan" ? await db.actionPlan.findFirst(where)
    : await db.risk.findFirst(where);
  if (!r) throw new NotFoundError();
  assertWriteScope(ctx, "strategy:edit", r.branchId);
}

export async function saveAnalysis(ctx: AuthContext, kind: "SWOT" | "PESTEL", input: z.infer<typeof analysisSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, input.id ? "strategy:edit" : "strategy:create", branchId);
  await assertExisting(ctx, kind === "SWOT" ? "swotAnalysis" : "pestelAnalysis", input.id);
  const data = { title: input.title, description: input.description, analysisDate: parseDateOnly(input.analysisDate), branchId };
  return db.$transaction(async (tx) => {
    const r = kind === "SWOT"
      ? input.id ? await tx.swotAnalysis.update({ where: { id: input.id }, data }) : await tx.swotAnalysis.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } })
      : input.id ? await tx.pestelAnalysis.update({ where: { id: input.id }, data }) : await tx.pestelAnalysis.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: kind === "SWOT" ? "SwotAnalysis" : "PestelAnalysis", entityId: r.id, branchId, after: { title: r.title } }, tx);
    return { id: r.id };
  });
}

export async function saveSwotItem(ctx: AuthContext, input: z.infer<typeof swotItemSchema>) {
  const a = await db.swotAnalysis.findFirst({ where: { id: input.analysisId, organizationId: ctx.orgId } });
  if (!a) throw new NotFoundError();
  assertWriteScope(ctx, "strategy:edit", a.branchId);
  const data = { quadrant: input.quadrant, description: input.description, impact: input.impact, ownerUserId: input.ownerUserId, evidence: input.evidence, actions: input.actions };
  return db.$transaction(async (tx) => {
    const i = input.id ? await tx.swotItem.update({ where: { id: input.id }, data }) : await tx.swotItem.create({ data: { analysisId: a.id, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "SwotAnalysis", entityId: a.id, branchId: a.branchId, after: { item: i.description, quadrant: i.quadrant } }, tx);
    return { id: i.id };
  });
}

export async function savePestelFactor(ctx: AuthContext, input: z.infer<typeof pestelFactorSchema>) {
  const a = await db.pestelAnalysis.findFirst({ where: { id: input.analysisId, organizationId: ctx.orgId } });
  if (!a) throw new NotFoundError();
  assertWriteScope(ctx, "strategy:edit", a.branchId);
  const data = { category: input.category, description: input.description, impact: input.impact, probability: input.probability, response: input.response, ownerUserId: input.ownerUserId };
  return db.$transaction(async (tx) => {
    const f = input.id ? await tx.pestelFactor.update({ where: { id: input.id }, data }) : await tx.pestelFactor.create({ data: { analysisId: a.id, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "PestelAnalysis", entityId: a.id, branchId: a.branchId, after: { factor: f.description, category: f.category } }, tx);
    return { id: f.id };
  });
}

export async function deleteAnalysisItem(ctx: AuthContext, kind: "SWOT" | "PESTEL", id: string) {
  const item = kind === "SWOT"
    ? await db.swotItem.findFirst({ where: { id, analysis: { organizationId: ctx.orgId } }, include: { analysis: true } })
    : await db.pestelFactor.findFirst({ where: { id, analysis: { organizationId: ctx.orgId } }, include: { analysis: true } });
  if (!item) throw new NotFoundError();
  assertWriteScope(ctx, "strategy:edit", item.analysis.branchId);
  await db.$transaction(async (tx) => {
    if (kind === "SWOT") await tx.swotItem.delete({ where: { id } });
    else await tx.pestelFactor.delete({ where: { id } });
    await audit(ctx, { action: "DELETE", entityType: kind === "SWOT" ? "SwotAnalysis" : "PestelAnalysis", entityId: item.analysisId, branchId: item.analysis.branchId, before: { item: item.description } }, tx);
  });
}

export async function saveObjective(ctx: AuthContext, input: z.infer<typeof objectiveSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, input.id ? "strategy:edit" : "strategy:create", branchId);
  await assertExisting(ctx, "strategicObjective", input.id);
  if (input.parentId && input.parentId === input.id) throw new AppError("Un objetivo no puede depender de sí mismo.");
  const data = {
    title: input.title, description: input.description, indicator: input.indicator, unit: input.unit, baselineValue: input.baselineValue, targetValue: input.targetValue,
    startDate: d(input.startDate), dueDate: parseDateOnly(input.dueDate), ownerUserId: input.ownerUserId, branchId, departmentId: input.departmentId, parentId: input.parentId, status: input.status,
  };
  return db.$transaction(async (tx) => {
    const o = input.id
      ? await tx.strategicObjective.update({ where: { id: input.id }, data })
      : await tx.strategicObjective.create({ data: { organizationId: ctx.orgId, ...data, currentValue: input.currentValue ?? input.baselineValue, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "StrategicObjective", entityId: o.id, branchId, after: { title: o.title, target: o.targetValue, status: o.status } }, tx);
    if (!input.id && o.ownerUserId && o.ownerUserId !== ctx.user.id) await notify(ctx.orgId, [o.ownerUserId], { type: "OBJECTIVE_ASSIGNED", title: `Objetivo asignado: ${o.title}`, link: `/estrategia/objetivos/${o.id}` }, tx);
    return { id: o.id };
  });
}

/** Avance (%) = (actual − inicial) / (meta − inicial) acotado a 0-100. Funciona para metas crecientes o decrecientes. */
export function objectiveProgress(baseline: { toString(): string }, target: { toString(): string }, current: { toString(): string }) {
  const b = dec(baseline);
  const t = dec(target);
  const c = dec(current);
  if (t.eq(b)) return c.eq(t) ? 100 : 0;
  const p = c.minus(b).div(t.minus(b)).times(100);
  return Math.max(0, Math.min(100, Number(p.toFixed(1))));
}

export async function recordProgress(ctx: AuthContext, input: z.infer<typeof progressSchema>) {
  const o = await db.strategicObjective.findFirst({ where: { id: input.objectiveId, organizationId: ctx.orgId } });
  if (!o) throw new NotFoundError();
  assertWriteScope(ctx, "strategy:edit", o.branchId);
  await db.$transaction(async (tx) => {
    await tx.objectiveProgress.create({ data: { objectiveId: o.id, value: input.value, note: input.note, userId: ctx.user.id } });
    const pct = objectiveProgress(o.baselineValue, o.targetValue, input.value);
    await tx.strategicObjective.update({ where: { id: o.id }, data: { currentValue: input.value, ...(pct >= 100 && o.status !== "CANCELLED" ? { status: "ACHIEVED" } : o.status === "NOT_STARTED" ? { status: "ON_TRACK" } : {}) } });
    await audit(ctx, { action: "PROGRESS", entityType: "StrategicObjective", entityId: o.id, branchId: o.branchId, before: { value: o.currentValue }, after: { value: input.value, pct }, context: input.note ?? undefined }, tx);
  });
}

export async function saveActionPlan(ctx: AuthContext, input: z.infer<typeof actionPlanSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, input.id ? "strategy:edit" : "strategy:create", branchId);
  await assertExisting(ctx, "actionPlan", input.id);
  const data = {
    title: input.title, description: input.description, initiatives: input.initiatives, objectiveId: input.objectiveId, ownerUserId: input.ownerUserId,
    startDate: d(input.startDate), dueDate: d(input.dueDate), budget: input.budget, risks: input.risks, results: input.results, branchId, status: input.status,
  };
  return db.$transaction(async (tx) => {
    const p = input.id ? await tx.actionPlan.update({ where: { id: input.id }, data }) : await tx.actionPlan.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "ActionPlan", entityId: p.id, branchId, after: { title: p.title, status: p.status } }, tx);
    return { id: p.id };
  });
}

export async function saveRisk(ctx: AuthContext, input: z.infer<typeof riskSchema>) {
  const branchId = parseBranchField(input.branchId);
  assertWriteScope(ctx, input.id ? "strategy:edit" : "strategy:create", branchId);
  await assertExisting(ctx, "risk", input.id);
  const data = { title: input.title, description: input.description, probability: input.probability, impact: input.impact, mitigation: input.mitigation, ownerUserId: input.ownerUserId, objectiveId: input.objectiveId, projectId: input.projectId, branchId, status: input.status };
  return db.$transaction(async (tx) => {
    const r = input.id ? await tx.risk.update({ where: { id: input.id }, data }) : await tx.risk.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Risk", entityId: r.id, branchId, after: { title: r.title, level: r.probability * r.impact } }, tx);
    return { id: r.id };
  });
}
