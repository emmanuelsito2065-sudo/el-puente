/**
 * Capacitación (RC7): plan por colaborador con la lista de lo que debe aprender (sale de las
 * responsabilidades y procedimientos de su puesto), material de apoyo por puesto, quién capacita,
 * duración = periodo de prueba, y evaluación final. Todo dentro de la sucursal del colaborador.
 */
import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { uploadDocument } from "@/server/services/documents";
import { parseDateOnly } from "@/lib/dates";
import { trialEndDate } from "@/lib/recruitment";
import type { trainingPlanSchema, planItemSchema, planEvaluationSchema, materialSchema, planTrainerSchema } from "./schemas";

export const TRAINING_EDIT = "recruitment:edit";

/** Semana sugerida para aprender cada responsabilidad: lo diario primero, lo mensual al final. */
export function weekFor(frequency: string): number {
  if (frequency === "DAILY") return 1;
  if (frequency === "WEEKLY") return 2;
  if (frequency === "BIWEEKLY" || frequency === "MONTHLY") return 3;
  return 4;
}

/** Lista inicial de temas a partir de la descripción del puesto. */
export async function itemsFromPosition(orgId: string, positionId: string | null, tx: Tx = db) {
  if (!positionId) return [];
  const [resp, procs] = await Promise.all([
    tx.positionResponsibility.findMany({ where: { positionId }, orderBy: { sortOrder: "asc" } }),
    tx.procedure.findMany({ where: { organizationId: orgId, positionId, status: "APPROVED" }, orderBy: { code: "asc" }, select: { code: true, title: true } }),
  ]);
  return [
    ...resp.map((r, i) => ({ title: r.description, responsibilityId: r.id, week: weekFor(r.frequency), sortOrder: i })),
    ...procs.map((p, i) => ({ title: `Procedimiento ${p.code}: ${p.title}`, responsibilityId: null, week: 2, sortOrder: 100 + i })),
  ];
}

async function assertTrainer(ctx: AuthContext, trainerId: string | null, branchId: string, tx: Tx = db) {
  if (!trainerId) return;
  const t = await tx.employee.findFirst({ where: { id: trainerId, organizationId: ctx.orgId, status: { in: ["ACTIVE", "ON_LEAVE"] } } });
  if (!t || t.branchId !== branchId) throw new AppError("Quien capacita debe ser un colaborador activo de la misma sucursal.", 400, { trainerEmployeeId: ["Elija a alguien de esta sucursal"] });
}

/** Crea el plan (también se usa al contratar desde Reclutamiento, dentro de la misma transacción). */
export async function createTrainingPlanTx(ctx: AuthContext, tx: Tx, input: { employeeId: string; trainerEmployeeId: string | null; startDate: string; duration: string | null; goal: string | null; applicationId?: string | null }) {
  const emp = await tx.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new NotFoundError();
  assertWriteScope(ctx, TRAINING_EDIT, emp.branchId);
  await assertTrainer(ctx, input.trainerEmployeeId, emp.branchId, tx);
  const active = await tx.trainingPlan.findFirst({ where: { employeeId: emp.id, status: "IN_PROGRESS" } });
  if (active) throw new AppError("Este colaborador ya tiene un plan de capacitación en curso.");
  const items = await itemsFromPosition(ctx.orgId, emp.positionId, tx);
  const plan = await tx.trainingPlan.create({
    data: {
      organizationId: ctx.orgId, branchId: emp.branchId, employeeId: emp.id, positionId: emp.positionId, applicationId: input.applicationId ?? null,
      trainerEmployeeId: input.trainerEmployeeId, startDate: parseDateOnly(input.startDate), endDate: parseDateOnly(trialEndDate(input.startDate, input.duration)),
      goal: input.goal, createdById: ctx.user.id, items: { create: items },
    },
  });
  await audit(ctx, { action: "CREATE", entityType: "TrainingPlan", entityId: plan.id, branchId: plan.branchId, after: { employeeId: emp.id, items: items.length } }, tx);
  return plan;
}

export async function createTrainingPlan(ctx: AuthContext, input: z.infer<typeof trainingPlanSchema>) {
  return db.$transaction(async (tx) => ({ id: (await createTrainingPlanTx(ctx, tx, input)).id }));
}

export async function loadPlan(ctx: AuthContext, id: string) {
  const p = await db.trainingPlan.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!p) throw new NotFoundError();
  return p;
}

/** Puede leer: reclutamiento o RH de la sucursal, quien capacita y el propio colaborador. */
export function canViewPlan(ctx: AuthContext, p: { branchId: string; employeeId: string; trainerEmployeeId: string | null }) {
  return can(ctx, "recruitment:view", p.branchId) || can(ctx, "hr:view", p.branchId) || (!!ctx.user.employeeId && (ctx.user.employeeId === p.employeeId || ctx.user.employeeId === p.trainerEmployeeId));
}

/** Puede palomear: quien edita capacitación en la sucursal o quien capacita. */
function canCheck(ctx: AuthContext, p: { branchId: string; trainerEmployeeId: string | null }) {
  return can(ctx, TRAINING_EDIT, p.branchId) || (!!ctx.user.employeeId && ctx.user.employeeId === p.trainerEmployeeId);
}

export async function savePlanItem(ctx: AuthContext, input: z.infer<typeof planItemSchema>) {
  const p = await loadPlan(ctx, input.planId);
  assertWriteScope(ctx, TRAINING_EDIT, p.branchId);
  if (p.status !== "IN_PROGRESS") throw new AppError("El plan ya terminó.");
  return db.$transaction(async (tx) => {
    if (input.id) {
      const it = await tx.trainingPlanItem.findFirst({ where: { id: input.id, planId: p.id } });
      if (!it) throw new NotFoundError();
      await tx.trainingPlanItem.update({ where: { id: it.id }, data: { title: input.title, week: input.week, notes: input.notes } });
    } else {
      const count = await tx.trainingPlanItem.count({ where: { planId: p.id } });
      await tx.trainingPlanItem.create({ data: { planId: p.id, title: input.title, week: input.week, notes: input.notes, sortOrder: 200 + count } });
    }
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "TrainingPlan", entityId: p.id, branchId: p.branchId, context: `Tema: ${input.title}` }, tx);
    return { id: p.id };
  });
}

export async function deletePlanItem(ctx: AuthContext, id: string) {
  const it = await db.trainingPlanItem.findFirst({ where: { id, plan: { organizationId: ctx.orgId } }, include: { plan: true } });
  if (!it) throw new NotFoundError();
  assertWriteScope(ctx, TRAINING_EDIT, it.plan.branchId);
  if (it.plan.status !== "IN_PROGRESS") throw new AppError("El plan ya terminó.");
  await db.$transaction(async (tx) => {
    await tx.trainingPlanItem.delete({ where: { id: it.id } });
    await audit(ctx, { action: "DELETE", entityType: "TrainingPlan", entityId: it.planId, branchId: it.plan.branchId, before: { title: it.title } }, tx);
  });
}

/** Palomear (o despalomear) un tema aprendido. */
export async function toggleItem(ctx: AuthContext, id: string, done: boolean) {
  const it = await db.trainingPlanItem.findFirst({ where: { id, plan: { organizationId: ctx.orgId } }, include: { plan: true } });
  if (!it) throw new NotFoundError();
  if (!canCheck(ctx, it.plan)) throw new ForbiddenError();
  if (it.plan.status !== "IN_PROGRESS") throw new AppError("El plan ya terminó.");
  await db.$transaction(async (tx) => {
    await tx.trainingPlanItem.update({ where: { id: it.id }, data: done ? { doneAt: new Date(), doneById: ctx.user.id } : { doneAt: null, doneById: null } });
    await audit(ctx, { action: "UPDATE", entityType: "TrainingPlan", entityId: it.planId, branchId: it.plan.branchId, context: `${done ? "Aprendido" : "Pendiente"}: ${it.title}` }, tx);
  });
}

export async function updatePlanTrainer(ctx: AuthContext, input: z.infer<typeof planTrainerSchema>) {
  const p = await loadPlan(ctx, input.id);
  assertWriteScope(ctx, TRAINING_EDIT, p.branchId);
  await assertTrainer(ctx, input.trainerEmployeeId, p.branchId);
  await db.$transaction(async (tx) => {
    await tx.trainingPlan.update({ where: { id: p.id }, data: { trainerEmployeeId: input.trainerEmployeeId, goal: input.goal } });
    await audit(ctx, { action: "UPDATE", entityType: "TrainingPlan", entityId: p.id, branchId: p.branchId, after: { trainerEmployeeId: input.trainerEmployeeId } }, tx);
  });
}

/** Evaluación al final del periodo de prueba. «Extender» mueve la fecha final y el plan sigue. */
export async function evaluatePlan(ctx: AuthContext, input: z.infer<typeof planEvaluationSchema>) {
  const p = await loadPlan(ctx, input.id);
  assertWriteScope(ctx, TRAINING_EDIT, p.branchId);
  if (p.status !== "IN_PROGRESS") throw new AppError("El plan ya fue evaluado.");
  if (input.finalResult === "EXTEND") {
    if (!input.newEndDate) throw new AppError("Indique hasta cuándo se extiende la prueba.", 400, { newEndDate: ["Obligatorio para extender"] });
    if (parseDateOnly(input.newEndDate) <= p.endDate) throw new AppError("La nueva fecha debe ser posterior al fin actual.", 400, { newEndDate: ["Debe ser posterior"] });
  }
  await db.$transaction(async (tx) => {
    await tx.trainingPlan.update({
      where: { id: p.id },
      data: input.finalResult === "EXTEND"
        ? { endDate: parseDateOnly(input.newEndDate!), finalNotes: input.finalNotes }
        : { status: "COMPLETED", finalResult: input.finalResult, finalNotes: input.finalNotes, evaluatedAt: new Date(), evaluatedById: ctx.user.id },
    });
    await audit(ctx, { action: "UPDATE", entityType: "TrainingPlan", entityId: p.id, branchId: p.branchId, after: { finalResult: input.finalResult }, context: "Evaluación al final del periodo de prueba" }, tx);
  });
}

export async function cancelPlan(ctx: AuthContext, id: string) {
  const p = await loadPlan(ctx, id);
  assertWriteScope(ctx, TRAINING_EDIT, p.branchId);
  if (p.status !== "IN_PROGRESS") throw new AppError("El plan ya terminó.");
  await db.$transaction(async (tx) => {
    await tx.trainingPlan.update({ where: { id: p.id }, data: { status: "CANCELLED" } });
    await audit(ctx, { action: "STATUS", entityType: "TrainingPlan", entityId: p.id, branchId: p.branchId, after: { status: "CANCELLED" } }, tx);
  });
}

// ------------------------------------------------------------------ Material de apoyo (por puesto)

export async function saveMaterial(ctx: AuthContext, input: z.infer<typeof materialSchema>) {
  const pos = await db.position.findFirst({ where: { id: input.positionId, organizationId: ctx.orgId } });
  if (!pos) throw new AppError("Puesto inválido.");
  assertWriteScope(ctx, TRAINING_EDIT, pos.branchId ?? ctx.activeBranchId);
  if (input.kind === "LINK" && !input.url) throw new AppError("Escriba el enlace.", 400, { url: ["Obligatorio para un enlace"] });
  if (input.kind === "PROCEDURE" && !input.procedureId) throw new AppError("Elija el procedimiento (paso a paso).", 400, { procedureId: ["Obligatorio"] });
  if (input.procedureId && !(await db.procedure.findFirst({ where: { id: input.procedureId, organizationId: ctx.orgId } }))) throw new AppError("Procedimiento inválido.");
  const data = { positionId: pos.id, branchId: pos.branchId, title: input.title, description: input.description, kind: input.kind, audience: input.audience, url: input.url, procedureId: input.kind === "PROCEDURE" ? input.procedureId : null };
  return db.$transaction(async (tx) => {
    if (input.id) {
      const m = await tx.trainingMaterial.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
      if (!m) throw new NotFoundError();
      assertWriteScope(ctx, TRAINING_EDIT, m.branchId ?? ctx.activeBranchId);
      await tx.trainingMaterial.update({ where: { id: m.id }, data: { ...data, ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}) } });
      await audit(ctx, { action: "UPDATE", entityType: "TrainingMaterial", entityId: m.id, branchId: m.branchId, after: { title: input.title } }, tx);
      return { id: m.id };
    }
    const count = await tx.trainingMaterial.count({ where: { organizationId: ctx.orgId, positionId: pos.id } });
    const m = await tx.trainingMaterial.create({ data: { organizationId: ctx.orgId, ...data, sortOrder: count, createdById: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "TrainingMaterial", entityId: m.id, branchId: m.branchId, after: { title: m.title } }, tx);
    return { id: m.id };
  });
}

export const MATERIAL_EXT = ["pdf", "png", "jpg", "jpeg", "webp", "docx", "xlsx", "pptx", "txt", "mp4", "webm", "mov"];

/** Adjunta el archivo del material (manual, imagen, video corto…). */
export async function attachMaterialFile(ctx: AuthContext, id: string, file: File) {
  const m = await db.trainingMaterial.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!m) throw new NotFoundError();
  assertWriteScope(ctx, TRAINING_EDIT, m.branchId ?? ctx.activeBranchId);
  await db.$transaction(async (tx) => {
    const doc = await uploadDocument(ctx, ctx.orgId, {
      file, title: `Capacitación — ${m.title}`, branchId: m.branchId, visibility: "INTERNAL", ownerModule: "training",
      links: [{ entityType: "TrainingMaterial", entityId: m.id, role: "MATERIAL" }], allowedExt: MATERIAL_EXT, writePermission: TRAINING_EDIT,
    }, tx);
    await tx.trainingMaterial.update({ where: { id: m.id }, data: { documentId: doc.id } });
    await audit(ctx, { action: "UPDATE", entityType: "TrainingMaterial", entityId: m.id, branchId: m.branchId, context: "Archivo adjunto" }, tx);
  });
}
