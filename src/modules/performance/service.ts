/**
 * Desempeño y bonos.
 *  - Las evaluaciones se basan en plantillas configurables; los criterios que no aplican se omiten.
 *  - Nadie se evalúa a sí mismo ni aprueba bonos que registró.
 *  - Los bonos no modifican salarios ni generan descuentos automáticos.
 *  - El pago de un bono registra un gasto en Finanzas (categoría «Bonos al personal»), sujeto a sus reglas de aprobación.
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, authorize, can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { notify, usersWithPermission } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { createTransaction } from "@/modules/finance/service";
import { parseDateOnly } from "@/lib/dates";
import { weightedScore, computeBonus } from "@/lib/performance";
import { notifySelfSubmitted } from "./development";
import { dec, toMoneyString } from "@/lib/money";
import type { templateSchema, criterionSchema, evaluationSchema, evaluationScoresSchema, bonusPlanSchema, bonusRuleSchema, bonusAwardSchema, awardDecisionSchema } from "./schemas";

export async function saveTemplate(ctx: AuthContext, input: z.infer<typeof templateSchema>) {
  authorize(ctx, "performance:edit", null, "Las plantillas de evaluación son configuración corporativa.");
  return db.$transaction(async (tx) => {
    const data = { name: input.name, description: input.description, positionId: input.positionId, isActive: input.isActive };
    const t = input.id ? await tx.evaluationTemplate.update({ where: { id: input.id }, data }) : await tx.evaluationTemplate.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "EvaluationTemplate", entityId: t.id, after: data }, tx);
    return { id: t.id };
  });
}

export async function saveCriterion(ctx: AuthContext, input: z.infer<typeof criterionSchema>) {
  authorize(ctx, "performance:edit", null);
  const t = await db.evaluationTemplate.findFirst({ where: { id: input.templateId, organizationId: ctx.orgId } });
  if (!t) throw new NotFoundError();
  return db.$transaction(async (tx) => {
    const count = await tx.evaluationCriterion.count({ where: { templateId: t.id } });
    const data = { name: input.name, description: input.description, weight: input.weight };
    const c = input.id ? await tx.evaluationCriterion.update({ where: { id: input.id }, data }) : await tx.evaluationCriterion.create({ data: { templateId: t.id, ...data, sortOrder: count } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "EvaluationTemplate", entityId: t.id, after: { criterion: c.name, weight: input.weight } }, tx);
    return { id: c.id };
  });
}

export async function deleteCriterion(ctx: AuthContext, id: string) {
  authorize(ctx, "performance:edit", null);
  const c = await db.evaluationCriterion.findFirst({ where: { id, template: { organizationId: ctx.orgId } }, include: { _count: { select: { results: true } } } });
  if (!c) throw new NotFoundError();
  if (c._count.results) throw new AppError("El criterio ya se usó en evaluaciones; no puede eliminarse. Cree otra plantilla si necesita cambiarlo.");
  await db.$transaction(async (tx) => {
    await tx.evaluationCriterion.delete({ where: { id } });
    await audit(ctx, { action: "DELETE", entityType: "EvaluationTemplate", entityId: c.templateId, before: { criterion: c.name } }, tx);
  });
}

export async function createEvaluation(ctx: AuthContext, input: z.infer<typeof evaluationSchema>) {
  const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new AppError("Empleado inválido.");
  assertWriteScope(ctx, "performance:create", emp.branchId);
  if (ctx.user.employeeId === emp.id) throw new ForbiddenError("No puede evaluarse a sí mismo.");
  const t = await db.evaluationTemplate.findFirst({ where: { id: input.templateId, organizationId: ctx.orgId, isActive: true }, include: { criteria: true } });
  if (!t) throw new AppError("Plantilla inválida.");
  if (!t.criteria.length) throw new AppError("La plantilla no tiene criterios.");
  if (parseDateOnly(input.periodEnd) < parseDateOnly(input.periodStart)) throw new AppError("El periodo es inválido.");
  return db.$transaction(async (tx) => {
    const e = await tx.evaluation.create({ data: { kind: "MANAGER", employeeId: emp.id, templateId: t.id, evaluatorUserId: ctx.user.id, periodStart: parseDateOnly(input.periodStart), periodEnd: parseDateOnly(input.periodEnd) } });
    await audit(ctx, { action: "CREATE", entityType: "Evaluation", entityId: e.id, branchId: emp.branchId, after: { employeeId: emp.id, template: t.name } }, tx);
    return { id: e.id };
  });
}

export async function saveEvaluationScores(ctx: AuthContext, input: z.infer<typeof evaluationScoresSchema>) {
  const e = await db.evaluation.findFirst({ where: { id: input.id, employee: { organizationId: ctx.orgId } }, include: { employee: { include: { user: true } }, template: { include: { criteria: true } } } });
  if (!e) throw new NotFoundError();
  const isSelfEval = e.kind === "SELF";
  if (isSelfEval) {
    // Autoevaluación: solo la propia persona la llena.
    if (ctx.user.employeeId !== e.employeeId || e.evaluatorUserId !== ctx.user.id) throw new ForbiddenError("Solo la persona evaluada puede llenar su autoevaluación.");
  } else {
    assertWriteScope(ctx, "performance:edit", e.employee.branchId);
    if (e.evaluatorUserId !== ctx.user.id && !can(ctx, "performance:approve", e.employee.branchId)) throw new ForbiddenError("Solo el evaluador asignado puede capturar la evaluación.");
  }
  if (e.status !== "DRAFT") throw new AppError("La evaluación ya fue enviada.");
  const valid = new Set(e.template.criteria.map((c) => c.id));
  const entries = Object.entries(input.scores).filter(([k, v]) => valid.has(k) && v !== "" && v !== "NA");
  for (const [, v] of entries) if (!/^[1-5](\.\d{1,2})?$/.test(v) || dec(v).gt(5)) throw new AppError("Las calificaciones deben estar entre 1 y 5.");
  const overall = weightedScore(entries.map(([k, v]) => ({ score: v, weight: e.template.criteria.find((c) => c.id === k)!.weight })));
  if (input.submit && !overall) throw new AppError("Califique al menos un criterio antes de enviar.");
  await db.$transaction(async (tx) => {
    await tx.evaluationResult.deleteMany({ where: { evaluationId: e.id } });
    await tx.evaluationResult.createMany({ data: entries.map(([k, v]) => ({ evaluationId: e.id, criterionId: k, score: v, comment: input.comments?.[k] || null })) });
    await tx.evaluation.update({
      where: { id: e.id },
      data: { overallScore: overall?.toFixed(2) ?? null, strengths: input.strengths, improvements: input.improvements, improvementPlan: input.improvementPlan, ...(input.submit ? { status: "SUBMITTED", submittedAt: new Date() } : {}) },
    });
    if (input.submit && isSelfEval) await notifySelfSubmitted(ctx, e, tx);
    if (input.submit && !isSelfEval) {
      await tx.employeeHistory.create({ data: { employeeId: e.employeeId, type: "EVALUATION", effectiveDate: e.periodEnd, description: `Evaluación «${e.template.name}»: ${overall!.toFixed(2)} / 5`, data: { evaluationId: e.id }, createdById: ctx.user.id } });
      await notify(ctx.orgId, [e.employee.user?.id], { type: "EVALUATION", title: "Tiene una evaluación de desempeño para revisar", link: `/desempeno/evaluaciones/${e.id}` }, tx);
    }
    await audit(ctx, { action: input.submit ? "SUBMIT" : "UPDATE", entityType: "Evaluation", entityId: e.id, branchId: e.employee.branchId, after: { overall: overall?.toFixed(2), criteria: entries.length } }, tx);
  });
}

export async function acknowledgeEvaluation(ctx: AuthContext, id: string) {
  const e = await db.evaluation.findFirst({ where: { id, employee: { organizationId: ctx.orgId } }, include: { employee: true } });
  if (!e) throw new NotFoundError();
  const isSelf = ctx.user.employeeId === e.employeeId;
  if (!isSelf && !can(ctx, "performance:edit", e.employee.branchId)) throw new ForbiddenError();
  if (e.status !== "SUBMITTED") throw new AppError("La evaluación no está lista para revisión.");
  await db.$transaction(async (tx) => {
    await tx.evaluation.update({ where: { id }, data: { status: "ACKNOWLEDGED", acknowledgedAt: new Date() } });
    await audit(ctx, { action: "ACKNOWLEDGE", entityType: "Evaluation", entityId: id, branchId: e.employee.branchId, context: isSelf ? "Revisada por el empleado" : "Revisión registrada" }, tx);
  });
}

// ------------------------------------------------------------------ Bonos

export async function saveBonusPlan(ctx: AuthContext, input: z.infer<typeof bonusPlanSchema>) {
  const branchId = parseBranchField(input.branchId);
  if (parseDateOnly(input.periodEnd) < parseDateOnly(input.periodStart)) throw new AppError("El periodo es inválido.");
  if (input.id) {
    const p = await db.bonusPlan.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!p) throw new NotFoundError();
    assertWriteScope(ctx, "bonuses:edit", p.branchId);
    if (p.status === "CLOSED") throw new AppError("El plan está cerrado.");
  } else assertWriteScope(ctx, "bonuses:create", branchId);
  return db.$transaction(async (tx) => {
    const data = { name: input.name, description: input.description, branchId, periodStart: parseDateOnly(input.periodStart), periodEnd: parseDateOnly(input.periodEnd), baseAmount: input.baseAmount, minAchievement: input.minAchievement, status: input.status };
    const p = input.id ? await tx.bonusPlan.update({ where: { id: input.id }, data }) : await tx.bonusPlan.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "BonusPlan", entityId: p.id, branchId, after: data }, tx);
    return { id: p.id };
  });
}

export async function saveBonusRule(ctx: AuthContext, input: z.infer<typeof bonusRuleSchema>) {
  const p = await db.bonusPlan.findFirst({ where: { id: input.planId, organizationId: ctx.orgId }, include: { _count: { select: { awards: true } } } });
  if (!p) throw new NotFoundError();
  assertWriteScope(ctx, "bonuses:edit", p.branchId);
  if (p._count.awards > 0) throw new AppError("El plan ya tiene bonos calculados; sus reglas no pueden cambiar.");
  return db.$transaction(async (tx) => {
    const data = { name: input.name, metric: input.metric, target: input.target, weight: input.weight, description: input.description };
    const r = input.id ? await tx.bonusRule.update({ where: { id: input.id }, data }) : await tx.bonusRule.create({ data: { planId: p.id, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "BonusPlan", entityId: p.id, branchId: p.branchId, after: { rule: r.name, target: input.target, weight: input.weight } }, tx);
    return { id: r.id };
  });
}

export async function calculateAward(ctx: AuthContext, input: z.infer<typeof bonusAwardSchema>) {
  const p = await db.bonusPlan.findFirst({ where: { id: input.planId, organizationId: ctx.orgId }, include: { rules: true } });
  if (!p) throw new NotFoundError();
  if (p.status !== "ACTIVE") throw new AppError("El plan debe estar activo para calcular bonos.");
  if (!p.rules.length) throw new AppError("El plan no tiene reglas.");
  const emp = await db.employee.findFirst({ where: { id: input.employeeId, organizationId: ctx.orgId } });
  if (!emp) throw new AppError("Empleado inválido.");
  if (p.branchId && emp.branchId !== p.branchId) throw new AppError("El empleado no pertenece a la sucursal del plan.");
  assertWriteScope(ctx, "bonuses:create", emp.branchId);
  const rules = p.rules.map((r) => ({ id: r.id, target: r.target, weight: r.weight, achieved: input.achieved[r.id] ?? "0" }));
  const calc = computeBonus(p.baseAmount, p.minAchievement, rules);
  const finalAmount = input.finalAmount && input.finalAmount !== "" ? input.finalAmount : calc.amount.toFixed(2);
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(finalAmount)) throw new AppError("Monto final inválido.");
  if (!dec(finalAmount).eq(calc.amount) && !input.notes) throw new AppError("Si el monto final difiere del calculado, explique el motivo en las notas.");
  const existing = await db.bonusAward.findUnique({ where: { planId_employeeId: { planId: p.id, employeeId: emp.id } } });
  if (existing && !["DRAFT", "REJECTED"].includes(existing.status)) throw new AppError("El bono de este empleado ya fue enviado o aprobado.");
  return db.$transaction(async (tx) => {
    const data = { achievementPct: calc.achievement.toFixed(2), calculatedAmount: calc.amount.toFixed(2), finalAmount: toMoneyString(finalAmount), notes: input.notes, status: "DRAFT" as const, createdById: ctx.user.id, rejectionReason: null };
    const a = existing ? await tx.bonusAward.update({ where: { id: existing.id }, data }) : await tx.bonusAward.create({ data: { planId: p.id, employeeId: emp.id, ...data } });
    await tx.bonusRuleResult.deleteMany({ where: { awardId: a.id } });
    await tx.bonusRuleResult.createMany({ data: rules.map((r, i) => ({ awardId: a.id, ruleId: r.id, achievedValue: toMoneyString(r.achieved), scorePct: calc.perRule[i]!.toFixed(2) })) });
    await audit(ctx, { action: "CALCULATE", entityType: "BonusAward", entityId: a.id, branchId: emp.branchId, after: { achievement: calc.achievement.toFixed(2), calculated: calc.amount.toFixed(2), final: finalAmount } }, tx);
    return { id: a.id };
  });
}

export async function decideAward(ctx: AuthContext, input: z.infer<typeof awardDecisionSchema>) {
  const a = await db.bonusAward.findFirst({ where: { id: input.id, plan: { organizationId: ctx.orgId } }, include: { plan: true, employee: { include: { user: true } } } });
  if (!a) throw new NotFoundError();
  const b = a.employee.branchId;
  if (ctx.user.employeeId === a.employeeId && input.decision !== "SUBMIT") throw new ForbiddenError("No puede resolver su propio bono.");
  switch (input.decision) {
    case "SUBMIT": {
      assertWriteScope(ctx, "bonuses:create", b);
      if (!["DRAFT", "REJECTED"].includes(a.status)) throw new AppError("Solo se envían bonos en borrador.");
      await db.$transaction(async (tx) => {
        await tx.bonusAward.update({ where: { id: a.id }, data: { status: "PENDING_APPROVAL" } });
        await audit(ctx, { action: "SUBMIT", entityType: "BonusAward", entityId: a.id, branchId: b }, tx);
      });
      const approvers = (await usersWithPermission(ctx.orgId, "bonuses:approve", b)).filter((u) => u !== a.createdById);
      await notify(ctx.orgId, approvers, { type: "BONUS_APPROVAL", priority: "HIGH", title: "Bono pendiente de aprobación", body: a.plan.name, link: `/desempeno/bonos/${a.planId}` });
      return;
    }
    case "APPROVE":
    case "REJECT": {
      authorize(ctx, input.decision === "APPROVE" ? "bonuses:approve" : "bonuses:reject", b);
      if (a.status !== "PENDING_APPROVAL") throw new AppError("El bono no está pendiente de aprobación.");
      if (a.createdById === ctx.user.id) throw new ForbiddenError("No puede aprobar un bono que usted calculó (conflicto de interés).");
      if (input.decision === "REJECT" && !input.reason) throw new AppError("Indique el motivo del rechazo.");
      await db.$transaction(async (tx) => {
        await tx.bonusAward.update({ where: { id: a.id }, data: input.decision === "APPROVE" ? { status: "APPROVED", approvedById: ctx.user.id, approvedAt: new Date() } : { status: "REJECTED", rejectionReason: input.reason } });
        await audit(ctx, { action: input.decision, entityType: "BonusAward", entityId: a.id, branchId: b, context: input.reason }, tx);
        await notify(ctx.orgId, [a.createdById], { type: "BONUS_DECISION", title: `Bono ${input.decision === "APPROVE" ? "aprobado" : "rechazado"}`, link: `/desempeno/bonos/${a.planId}` }, tx);
      });
      return;
    }
    case "PAY": {
      authorize(ctx, "bonuses:pay", b);
      if (a.status !== "APPROVED") throw new AppError("Solo se pagan bonos aprobados.");
      if (!input.accountId) throw new AppError("Seleccione la cuenta de pago.");
      if (dec(a.finalAmount).isZero()) throw new AppError("El bono tiene monto cero.");
      const cat = await db.financialCategory.findFirst({ where: { organizationId: ctx.orgId, kind: "EXPENSE", name: "Bonos al personal" } })
        ?? await db.financialCategory.findFirst({ where: { organizationId: ctx.orgId, kind: "EXPENSE", statementGroup: "OPERATING_EXPENSE", isActive: true } });
      if (!cat) throw new AppError("No existe una categoría de gasto para registrar el pago.");
      const notSubject = await db.taxConfiguration.findFirst({ where: { organizationId: ctx.orgId, treatment: "NOT_SUBJECT", isActive: true } });
      await db.$transaction(async (tx) => {
        const t = await createTransaction(ctx, {
          kind: "EXPENSE", branchId: b, date: new Date().toISOString().slice(0, 10), concept: `Bono: ${a.plan.name} — ${a.employee.firstName} ${a.employee.lastName}`.slice(0, 200),
          description: null, settlement: "PAID", dueDate: null, accountId: input.accountId ?? null, counterAccountId: null, paymentMethod: "TRANSFER", counterpartyName: `${a.employee.firstName} ${a.employee.lastName}`,
          supplierId: null, campaignId: null, hasInvoice: false, invoiceUuid: null, responsibleName: null, notes: `Pago de bono aprobado ${a.id}`, submit: true,
          lines: [{ categoryId: cat.id, description: "Bono al personal", amount: a.finalAmount.toFixed(2), taxConfigurationId: notSubject?.id ?? null, taxIncluded: true, taxCreditable: false }],
        }, { tx });
        await tx.bonusAward.update({ where: { id: a.id }, data: { status: "PAID", paidAt: new Date(), transactionId: t.id } });
        await tx.employeeHistory.create({ data: { employeeId: a.employeeId, type: "RECOGNITION", effectiveDate: parseDateOnly(new Date().toISOString().slice(0, 10)), description: `Bono pagado: ${a.plan.name}`, data: { awardId: a.id }, createdById: ctx.user.id } });
        await audit(ctx, { action: "PAY", entityType: "BonusAward", entityId: a.id, branchId: b, after: { transactionId: t.id, financeStatus: t.status } }, tx);
      });
      return;
    }
  }
}
