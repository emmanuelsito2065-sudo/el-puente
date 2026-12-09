/**
 * Desempeño para el desarrollo de la persona (Sección 2):
 *  - Plantilla por puesto: criterios generales + uno por cada responsabilidad del puesto.
 *  - Autoevaluación del colaborador, para comparar con la del jefe.
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, authorize, can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { notify } from "@/server/services/notifications";
import { GENERAL_CRITERIA, SCALE } from "@/lib/performance";
import type { positionTemplateSchema, selfEvaluationSchema } from "./schemas";

/** Crea (o devuelve) la plantilla de evaluación de un puesto. */
export async function createPositionTemplate(ctx: AuthContext, input: z.infer<typeof positionTemplateSchema>) {
  authorize(ctx, "performance:edit", null, "Las plantillas de evaluación son configuración corporativa.");
  const pos = await db.position.findFirst({ where: { id: input.positionId, organizationId: ctx.orgId, archivedAt: null }, include: { responsibilities: { orderBy: { sortOrder: "asc" } } } });
  if (!pos) throw new NotFoundError("Puesto no encontrado.");
  const existing = await db.evaluationTemplate.findFirst({ where: { organizationId: ctx.orgId, positionId: pos.id, isActive: true } });
  if (existing) throw new AppError(`El puesto ya tiene la plantilla «${existing.name}». Edítela o desactívela antes de crear otra.`);
  return db.$transaction(async (tx) => {
    const t = await tx.evaluationTemplate.create({ data: { organizationId: ctx.orgId, name: `Evaluación — ${pos.title}`, description: "Criterios generales para todos y criterios propios del puesto (sus responsabilidades).", positionId: pos.id } });
    let order = 0;
    for (const g of GENERAL_CRITERIA) {
      await tx.evaluationCriterion.create({ data: { templateId: t.id, name: g.name, description: g.description, weight: "1", isGeneral: true, sortOrder: order++, scaleGuide: g.guide } });
    }
    for (const r of pos.responsibilities) {
      await tx.evaluationCriterion.create({
        data: {
          templateId: t.id, name: r.description.slice(0, 150), description: r.evidence ? `Cómo se comprueba: ${r.evidence}` : null, weight: "1.5", isGeneral: false, sortOrder: order++,
          scaleGuide: { "1": "No lo hace o lo hace mal.", "3": SCALE[3].meaning, "5": "Lo hace siempre bien y enseña a otros." },
        },
      });
    }
    await audit(ctx, { action: "CREATE", entityType: "EvaluationTemplate", entityId: t.id, after: { puesto: pos.title, generales: GENERAL_CRITERIA.length, delPuesto: pos.responsibilities.length } }, tx);
    return { id: t.id, puesto: pos.responsibilities.length };
  });
}

/** El colaborador abre su autoevaluación a partir de la evaluación que le hace su jefe. */
export async function createSelfEvaluation(ctx: AuthContext, input: z.infer<typeof selfEvaluationSchema>) {
  const m = await db.evaluation.findFirst({ where: { id: input.id, employee: { organizationId: ctx.orgId } } });
  if (!m || m.kind !== "MANAGER") throw new NotFoundError();
  if (ctx.user.employeeId !== m.employeeId) throw new ForbiddenError("Solo la persona evaluada puede hacer su autoevaluación.");
  if (!can(ctx, "performance:view_own") && !can(ctx, "performance:view")) throw new ForbiddenError();
  const dup = await db.evaluation.findFirst({ where: { employeeId: m.employeeId, templateId: m.templateId, periodStart: m.periodStart, periodEnd: m.periodEnd, kind: "SELF" } });
  if (dup) return { id: dup.id };
  return db.$transaction(async (tx) => {
    const e = await tx.evaluation.create({ data: { employeeId: m.employeeId, templateId: m.templateId, evaluatorUserId: ctx.user.id, periodStart: m.periodStart, periodEnd: m.periodEnd, kind: "SELF" } });
    await audit(ctx, { action: "CREATE", entityType: "Evaluation", entityId: e.id, context: "Autoevaluación" }, tx);
    return { id: e.id };
  });
}

/** Autoevaluación y evaluación del jefe del mismo periodo (para compararlas). */
export async function pairedEvaluation(e: { id: string; employeeId: string; templateId: string; periodStart: Date; periodEnd: Date; kind: string }) {
  return db.evaluation.findFirst({
    where: { employeeId: e.employeeId, templateId: e.templateId, periodStart: e.periodStart, periodEnd: e.periodEnd, kind: e.kind === "SELF" ? "MANAGER" : "SELF", id: { not: e.id } },
    include: { results: true },
  });
}

/** Avisa al jefe que el colaborador terminó su autoevaluación. */
export async function notifySelfSubmitted(ctx: AuthContext, e: { id: string; employeeId: string; templateId: string; periodStart: Date; periodEnd: Date }, tx: Parameters<typeof notify>[3]) {
  const m = await db.evaluation.findFirst({ where: { employeeId: e.employeeId, templateId: e.templateId, periodStart: e.periodStart, periodEnd: e.periodEnd, kind: "MANAGER" } });
  if (m) await notify(ctx.orgId, [m.evaluatorUserId], { type: "EVALUATION", title: "Un colaborador terminó su autoevaluación", link: `/desempeno/evaluaciones/${m.id}` }, tx);
}
