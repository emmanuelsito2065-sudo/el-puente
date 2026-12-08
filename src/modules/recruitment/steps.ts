/**
 * Método «Reclutamiento 10 pasos» (RC6). Pasos 1-3 y 10 se guardan por vacante; 4-9 por candidato.
 * Todo queda dentro de la sucursal de la vacante y con historial.
 */
import "server-only";
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { getSetting, setSetting } from "@/server/services/settings";
import { nextNoticeVersion } from "@/lib/privacy-template";
import { localDateString } from "@/lib/dates";
import { label } from "@/lib/labels";
import type {
  step1Schema, step2Schema, step3Schema, step10Schema, screeningDecisionSchema, formResultSchema, thankSchema, trialSchema, manualApplicationSchema,
} from "./schemas";

type StepInput =
  | ({ step: 1 } & z.infer<typeof step1Schema>)
  | ({ step: 2 } & z.infer<typeof step2Schema>)
  | ({ step: 3 } & z.infer<typeof step3Schema>)
  | ({ step: 10 } & z.infer<typeof step10Schema>);

/** Guarda un paso de la vacante. Los pasos 1 y 2 actualizan también la vacante (lo que ve el candidato y quien contrata). */
export async function saveRecruitmentStep(ctx: AuthContext, input: StepInput) {
  const v = await db.jobVacancy.findFirst({ where: { id: input.vacancyId, organizationId: ctx.orgId } });
  if (!v) throw new NotFoundError();
  assertWriteScope(ctx, "recruitment:edit", v.branchId);
  const { vacancyId: _v, completed, step, ...data } = input;
  let vacancyUpdate: Prisma.JobVacancyUpdateInput | null = null;
  if (input.step === 1) {
    if (input.positionId) {
      const p = await db.position.findFirst({ where: { id: input.positionId, organizationId: ctx.orgId, archivedAt: null } });
      if (!p || (p.branchId && p.branchId !== v.branchId)) throw new AppError("El puesto no pertenece a la sucursal de la vacante.");
    }
    vacancyUpdate = {
      description: input.functions, requirements: input.requirements, responsibilities: input.offer,
      positionId: input.positionId,
    };
  }
  if (input.step === 2) {
    const lines = [
      input.education && `Escolaridad: ${input.education}`,
      input.experience && `Experiencia: ${input.experience}`,
      input.skills && `Habilidades: ${input.skills}`,
      input.attitudes && `Actitudes y valores: ${input.attitudes}`,
      input.disc && `Estilo de comportamiento (DISC): ${label("DiscStyle", input.disc)}`,
    ].filter(Boolean);
    vacancyUpdate = { candidateProfile: lines.join("\n") || null };
  }
  return db.$transaction(async (tx) => {
    const prev = await tx.recruitmentStep.findUnique({ where: { vacancyId_step: { vacancyId: v.id, step } } });
    const json = data as unknown as Prisma.InputJsonValue;
    const completedAt = completed ? prev?.completedAt ?? new Date() : null;
    const s = prev
      ? await tx.recruitmentStep.update({ where: { id: prev.id }, data: { data: json, completedAt, completedById: completed ? prev.completedById ?? ctx.user.id : null, updatedById: ctx.user.id } })
      : await tx.recruitmentStep.create({ data: { vacancyId: v.id, step, data: json, completedAt, completedById: completed ? ctx.user.id : null, updatedById: ctx.user.id } });
    if (vacancyUpdate) await tx.jobVacancy.update({ where: { id: v.id }, data: vacancyUpdate });
    await audit(ctx, { action: prev ? "UPDATE" : "CREATE", entityType: "JobVacancy", entityId: v.id, branchId: v.branchId, context: `Reclutamiento 10 pasos — paso ${step}${completed ? " (terminado)" : ""}` }, tx);
    return { id: s.id };
  });
}

async function loadApp(ctx: AuthContext, id: string, perm = "recruitment:edit") {
  const a = await db.application.findFirst({ where: { id, organizationId: ctx.orgId }, include: { vacancy: true } });
  if (!a) throw new NotFoundError();
  assertWriteScope(ctx, perm, a.vacancy.branchId);
  if (["HIRED", "CANCELLED"].includes(a.status)) throw new AppError("Este proceso ya terminó.");
  return a;
}

type App = Awaited<ReturnType<typeof loadApp>>;
async function moveStatus(tx: Prisma.TransactionClient, ctx: AuthContext, a: App, to: App["status"], note: string) {
  if (a.status === to) return;
  await tx.application.update({ where: { id: a.id }, data: { status: to, ...(to === "REJECTED" ? { decisionNotes: note } : {}) } });
  await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: to, note, userId: ctx.user.id } });
}

/** Paso 4: ¿pasa el primer filtro? Si no pasa, el candidato queda descartado con el motivo. */
export async function screeningDecision(ctx: AuthContext, input: z.infer<typeof screeningDecisionSchema>) {
  const passed = input.passed === "yes";
  const a = await loadApp(ctx, input.id, passed ? "recruitment:edit" : "recruitment:approve");
  if (!passed && !input.screeningNotes) throw new AppError("Escriba por qué no pasa el filtro (queda en el historial interno).", 400, { screeningNotes: ["Obligatorio si no pasa"] });
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { screeningPassed: passed, screeningNotes: input.screeningNotes } });
    if (passed && ["RECEIVED", "IN_REVIEW"].includes(a.status)) await moveStatus(tx, ctx, a, "SHORTLISTED", "Pasó el primer filtro (paso 4)");
    if (!passed) await moveStatus(tx, ctx, a, "REJECTED", `No pasó el primer filtro: ${input.screeningNotes}`);
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { screeningPassed: passed }, context: "Paso 4 — primer filtro" }, tx);
  });
}

/** Paso 5: resultado del cuestionario exprés (Google Forms). */
export async function recordFormResult(ctx: AuthContext, input: z.infer<typeof formResultSchema>) {
  const pass = input.formResult === "PASS";
  const a = await loadApp(ctx, input.id, pass ? "recruitment:edit" : "recruitment:approve");
  if (a.screeningPassed !== true) throw new AppError("Primero registre que el candidato pasó el primer filtro (paso 4).");
  if (input.formQuestionnaireId && !(await db.questionnaire.findFirst({ where: { id: input.formQuestionnaireId, organizationId: ctx.orgId } }))) throw new AppError("Cuestionario inválido.");
  if (!pass && !input.formNotes) throw new AppError("Escriba por qué no cumple (queda en el historial interno).", 400, { formNotes: ["Obligatorio si no cumple"] });
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { formQuestionnaireId: input.formQuestionnaireId, formResult: input.formResult, formNotes: input.formNotes, formReviewedAt: new Date() } });
    if (pass && ["RECEIVED", "IN_REVIEW", "SHORTLISTED", "QUESTIONNAIRE_PENDING"].includes(a.status)) await moveStatus(tx, ctx, a, "IN_EVALUATION", "Cumple con el cuestionario exprés (paso 5)");
    if (!pass) await moveStatus(tx, ctx, a, "REJECTED", `No cumple con el cuestionario exprés: ${input.formNotes}`);
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { formResult: input.formResult }, context: "Paso 5 — cuestionario exprés" }, tx);
  });
}

/** Paso 8: agradecer a quien no fue elegido (queda descartado con registro de que se le agradeció). */
export async function thankCandidate(ctx: AuthContext, input: z.infer<typeof thankSchema>) {
  const a = await loadApp(ctx, input.id, "recruitment:approve");
  if (a.thankedAt) throw new AppError("Ya se registró el agradecimiento.");
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { thankedAt: new Date() } });
    await moveStatus(tx, ctx, a, "REJECTED", `Se le agradeció su participación (paso 8)${input.note ? `: ${input.note}` : ""}`);
    if (a.status === "REJECTED") await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: "REJECTED", note: "Se le agradeció su participación (paso 8)", userId: ctx.user.id } });
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, context: "Paso 8 — agradecimiento" }, tx);
  });
}

/** Paso 9: acuerdo del periodo de prueba (se usa para el plan de capacitación al contratar). */
export async function saveTrial(ctx: AuthContext, input: z.infer<typeof trialSchema>) {
  const a = await loadApp(ctx, input.id);
  if (a.status !== "SELECTED") throw new AppError("El periodo de prueba se acuerda con la persona elegida (paso 8: «Elegir»).");
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { trialDuration: input.trialDuration, trialMode: input.trialMode, trialContract: input.trialContract === "yes", trialNotes: input.trialNotes } });
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { trialDuration: input.trialDuration, trialMode: input.trialMode }, context: "Paso 9 — periodo de prueba" }, tx);
  });
}

/** Captura manual de un candidato que llegó por Facebook, letrero, recomendación o en persona (RC8). */
export async function addManualApplication(ctx: AuthContext, input: z.infer<typeof manualApplicationSchema>) {
  const v = await db.jobVacancy.findFirst({ where: { id: input.vacancyId, organizationId: ctx.orgId } });
  if (!v) throw new NotFoundError();
  assertWriteScope(ctx, "recruitment:edit", v.branchId);
  if (["FILLED", "CANCELLED"].includes(v.status)) throw new AppError("La vacante ya está cerrada definitivamente.");
  const [notice, version] = await Promise.all([getSetting(ctx.orgId, "recruitment.privacyNotice"), getSetting(ctx.orgId, "recruitment.privacyNoticeVersion")]);
  if (!notice) throw new AppError("Primero registre el aviso de privacidad (Reclutamiento › Más opciones › Aviso de privacidad).");
  const email = input.email ?? "";
  if (email) {
    const dup = await db.application.findFirst({ where: { vacancyId: v.id, email, status: { notIn: ["REJECTED", "CANCELLED"] } } });
    if (dup) throw new AppError("Ya hay una solicitud activa con este correo para esta vacante.");
  }
  return db.$transaction(async (tx) => {
    const a = await tx.application.create({
      data: {
        organizationId: ctx.orgId, vacancyId: v.id, firstName: input.firstName, lastName: input.lastName, email, phone: input.phone,
        experience: input.experience, availability: input.availability, source: input.source, privacyNoticeVersion: String(version), consentAt: new Date(),
      },
    });
    await tx.recruitmentEvent.create({ data: { applicationId: a.id, toStatus: "RECEIVED", note: `Capturada a mano (${label("ApplicationSource", input.source)}); el candidato aceptó el aviso de privacidad`, userId: ctx.user.id } });
    await audit(ctx, { action: "CREATE", entityType: "Application", entityId: a.id, branchId: v.branchId, context: "Captura manual" }, tx);
    return { id: a.id };
  });
}

/** Paso 8: elegir a la persona (queda «Seleccionada» y pasa al periodo de prueba). */
export async function selectCandidate(ctx: AuthContext, id: string) {
  const a = await loadApp(ctx, id, "recruitment:approve");
  if (a.status === "REJECTED") throw new AppError("El candidato fue descartado.");
  if (a.status === "SELECTED") return;
  await db.$transaction(async (tx) => {
    await moveStatus(tx, ctx, a, "SELECTED", "Elegido(a) entre los mejores (paso 8)");
    await audit(ctx, { action: "STATUS", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, before: { status: a.status }, after: { status: "SELECTED" }, context: "Paso 8 — elegido" }, tx);
  });
}

/** Aviso de privacidad para candidatos: al guardarlo la versión se pone sola con la fecha (RC10). */
export async function savePrivacyNotice(ctx: AuthContext, text: string, reason: string | null) {
  if (/\[[A-ZÁÉÍÓÚÑ ,./()-]{4,}\]/.test(text)) throw new AppError("Aún hay espacios por llenar entre [CORCHETES]. Complételos antes de guardar.", 400, { value: ["Llene los datos entre corchetes"] });
  const current = await getSetting(ctx.orgId, "recruitment.privacyNoticeVersion");
  const version = nextNoticeVersion(typeof current === "string" ? current : null, localDateString(new Date()));
  await setSetting(ctx, { key: "recruitment.privacyNotice", value: text, branchId: null, reason: reason ?? undefined });
  await setSetting(ctx, { key: "recruitment.privacyNoticeVersion", value: version, branchId: null, reason: "Versión automática por fecha" });
  return { version };
}
