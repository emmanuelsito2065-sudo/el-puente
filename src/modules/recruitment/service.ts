/**
 * Reclutamiento y selección: vacante → solicitud pública → filtro → cuestionario → entrevista →
 * referencias → evaluación → decisión → contratación (conversión a empleado sin recapturar datos).
 * Ninguna decisión laboral se automatiza: los puntajes solo apoyan a la persona que decide.
 */
import type { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, authorize, can } from "@/server/authz";
import { createTrainingPlanTx, TRAINING_EDIT } from "@/modules/training/service";
import { AppError, NotFoundError } from "@/server/errors";
import { enforce } from "@/server/rate-limit";
import { notify, usersWithPermission } from "@/server/services/notifications";
import { getSetting } from "@/server/services/settings";
import { uploadDocument } from "@/server/services/documents";
import { createEmployee } from "@/modules/hr/service";
import { parseDateOnly, parseDateTimeLocal } from "@/lib/dates";
import { slugify } from "@/lib/utils";
import { canTransition, DECISION_STATUSES, scoreQuestionnaire, type AppStatus } from "@/lib/recruitment";
import { dec } from "@/lib/money";
import type { vacancySchema, vacancyStatusSchema, publicApplicationSchema, applicationStatusSchema, interviewSchema, interviewResultSchema, referenceSchema, hireSchema, questionnaireSchema, questionSchema, publicQuestionnaireSchema } from "./schemas";
import { INTERVIEW_CRITERIA } from "./schemas";

// ------------------------------------------------------------------ Vacantes

export async function saveVacancy(ctx: AuthContext, input: z.infer<typeof vacancySchema>) {
  if (input.salaryMin && input.salaryMax && dec(input.salaryMax).lt(dec(input.salaryMin))) throw new AppError("El salario máximo debe ser mayor o igual al mínimo.", 400, { salaryMax: ["Menor que el mínimo"] });
  const branch = await db.branch.findFirst({ where: { id: input.branchId, organizationId: ctx.orgId } });
  if (!branch) throw new AppError("Sucursal inválida.");
  if (input.departmentId) {
    const d = await db.department.findFirst({ where: { id: input.departmentId, organizationId: ctx.orgId } });
    if (!d || (d.branchId && d.branchId !== input.branchId)) throw new AppError("El departamento no pertenece a la sucursal elegida.", 400, { departmentId: ["Elija un departamento de esta sucursal"] });
  }
  // Formulario simple (9 campos): descripción, requisitos y perfil se escriben en los pasos 1 y 2 y no se pierden al editar aquí.
  const data = {
    title: input.title, branchId: input.branchId, departmentId: input.departmentId, schedule: input.schedule,
    employmentType: input.employmentType, salaryMin: input.salaryMin, salaryMax: input.salaryMax, showSalary: input.showSalary, openings: input.openings,
    closesAt: input.closesAt ? parseDateOnly(input.closesAt) : null, ownerUserId: input.ownerUserId ?? ctx.user.id,
  };
  if (!input.id) {
    assertWriteScope(ctx, "recruitment:create", input.branchId);
    const publicSlug = `${slugify(input.title)}-${randomBytes(4).toString("hex")}`;
    return db.$transaction(async (tx) => {
      const v = await tx.jobVacancy.create({ data: { organizationId: ctx.orgId, ...data, description: "", publicSlug, createdById: ctx.user.id } });
      await audit(ctx, { action: "CREATE", entityType: "JobVacancy", entityId: v.id, branchId: v.branchId, after: { title: v.title } }, tx);
      return { id: v.id };
    });
  }
  const before = await db.jobVacancy.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!before) throw new NotFoundError();
  assertWriteScope(ctx, "recruitment:edit", before.branchId);
  assertWriteScope(ctx, "recruitment:edit", input.branchId);
  return db.$transaction(async (tx) => {
    await tx.jobVacancy.update({ where: { id: before.id }, data });
    await audit(ctx, { action: "UPDATE", entityType: "JobVacancy", entityId: before.id, branchId: input.branchId, after: { title: input.title } }, tx);
    return { id: before.id };
  });
}

export async function setVacancyStatus(ctx: AuthContext, input: z.infer<typeof vacancyStatusSchema>) {
  const v = await db.jobVacancy.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!v) throw new NotFoundError();
  assertWriteScope(ctx, "recruitment:edit", v.branchId);
  if (["FILLED", "CANCELLED"].includes(v.status) && input.status !== "DRAFT") throw new AppError("La vacante ya fue cerrada definitivamente.");
  if (input.status === "PUBLISHED") {
    const notice = await getSetting(ctx.orgId, "recruitment.privacyNotice");
    if (!notice) throw new AppError("Antes de publicar, la dirección debe registrar el aviso de privacidad para candidatos (Reclutamiento › Aviso de privacidad).");
  }
  await db.$transaction(async (tx) => {
    await tx.jobVacancy.update({ where: { id: v.id }, data: { status: input.status, ...(input.status === "PUBLISHED" && !v.publishedAt ? { publishedAt: new Date() } : {}) } });
    await audit(ctx, { action: "STATUS", entityType: "JobVacancy", entityId: v.id, branchId: v.branchId, before: { status: v.status }, after: { status: input.status }, context: input.reason }, tx);
  });
}

// ------------------------------------------------------------------ Solicitud pública

export async function publicVacancy(slug: string) {
  const v = await db.jobVacancy.findUnique({ where: { publicSlug: slug } });
  if (!v || v.status !== "PUBLISHED") return null;
  if (v.closesAt && v.closesAt < parseDateOnly(new Date().toISOString().slice(0, 10))) return null;
  const branch = await db.branch.findUnique({ where: { id: v.branchId } });
  const [notice, noticeVersion] = await Promise.all([getSetting(v.organizationId, "recruitment.privacyNotice"), getSetting(v.organizationId, "recruitment.privacyNoticeVersion")]);
  return { vacancy: v, branchName: branch?.name ?? "", notice, noticeVersion };
}

export async function submitPublicApplication(input: z.infer<typeof publicApplicationSchema>, meta: { ip: string | null; cv?: File | null }) {
  await enforce(`apply:ip:${meta.ip ?? "unknown"}`, 10, 60 * 60, "Ha enviado demasiadas solicitudes. Intente más tarde.");
  const pub = await publicVacancy(input.slug);
  if (!pub) throw new AppError("La vacante no está disponible.");
  if (!pub.notice) throw new AppError("Esta vacante no puede recibir solicitudes en este momento (aviso de privacidad pendiente).");
  const v = pub.vacancy;
  const dup = await db.application.findFirst({ where: { vacancyId: v.id, email: input.email, status: { notIn: ["REJECTED", "CANCELLED"] } } });
  if (dup) throw new AppError("Ya recibimos una solicitud con este correo para esta vacante.");

  const app = await db.$transaction(async (tx) => {
    const a = await tx.application.create({
      data: {
        organizationId: v.organizationId, vacancyId: v.id, firstName: input.firstName, lastName: input.lastName, email: input.email, phone: input.phone,
        city: input.city, experience: input.experience, education: input.education, availability: input.availability, expectedSalary: input.expectedSalary,
        coverLetter: input.coverLetter, privacyNoticeVersion: pub.noticeVersion, consentAt: new Date(), consentIp: meta.ip,
      },
    });
    await tx.recruitmentEvent.create({ data: { applicationId: a.id, toStatus: "RECEIVED", note: "Solicitud recibida desde el formulario público" } });
    await tx.auditLog.create({ data: { organizationId: v.organizationId, action: "CREATE", entityType: "Application", entityId: a.id, branchId: v.branchId, context: "Formulario público", ip: meta.ip } });
    if (meta.cv && meta.cv.size > 0) {
      await uploadDocument(null, v.organizationId, {
        file: meta.cv, title: `CV — ${input.firstName} ${input.lastName}`, branchId: v.branchId, visibility: "CONFIDENTIAL", ownerModule: "recruitment",
        links: [{ entityType: "Application", entityId: a.id, role: "CV" }], allowedExt: ["pdf", "docx", "jpg", "jpeg", "png"], publicUpload: true,
      }, tx);
    }
    return a;
  });
  const recipients = [v.ownerUserId, ...(await usersWithPermission(v.organizationId, "recruitment:edit", v.branchId))];
  await notify(v.organizationId, recipients, { type: "APPLICATION_RECEIVED", title: `Nueva solicitud: ${v.title}`, link: `/reclutamiento/solicitudes/${app.id}`, entityType: "Application", entityId: app.id });
  return { id: app.id };
}

// ------------------------------------------------------------------ Gestión de solicitudes

async function loadApplication(ctx: AuthContext, id: string) {
  const a = await db.application.findFirst({ where: { id, organizationId: ctx.orgId }, include: { vacancy: true } });
  if (!a) throw new NotFoundError();
  return a;
}

export async function changeApplicationStatus(ctx: AuthContext, input: z.infer<typeof applicationStatusSchema>) {
  const a = await loadApplication(ctx, input.id);
  const perm = DECISION_STATUSES.includes(input.status) ? "recruitment:approve" : "recruitment:edit";
  assertWriteScope(ctx, perm, a.vacancy.branchId);
  if (!canTransition(a.status as AppStatus, input.status)) throw new AppError(`No es posible pasar de «${a.status}» a «${input.status}».`);
  if (input.status === "REJECTED" && !input.reason) throw new AppError("Indique el motivo del rechazo (se conserva en el historial interno).");
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { status: input.status, ...(DECISION_STATUSES.includes(input.status) ? { decisionNotes: input.reason } : {}) } });
    await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: input.status, note: input.reason, userId: ctx.user.id } });
    await audit(ctx, { action: "STATUS", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, before: { status: a.status }, after: { status: input.status }, context: input.reason }, tx);
  });
}

export async function saveScreening(ctx: AuthContext, id: string, notes: string | null) {
  const a = await loadApplication(ctx, id);
  assertWriteScope(ctx, "recruitment:edit", a.vacancy.branchId);
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { screeningNotes: notes } });
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, context: "Notas de primer filtro" }, tx);
  });
}

/** Genera el enlace privado del cuestionario (token de un solo uso) y cambia el estado. */
export async function sendQuestionnaire(ctx: AuthContext, id: string) {
  const a = await loadApplication(ctx, id);
  assertWriteScope(ctx, "recruitment:edit", a.vacancy.branchId);
  const qId = a.vacancy.questionnaireId ?? (await db.questionnaire.findFirst({ where: { organizationId: ctx.orgId, isDefault: true, isActive: true } }))?.id;
  if (!qId) throw new AppError("No hay un cuestionario activo asignado a la vacante.");
  if (!canTransition(a.status as AppStatus, "QUESTIONNAIRE_PENDING") && a.status !== "QUESTIONNAIRE_PENDING") throw new AppError("En el estado actual no es posible enviar el cuestionario.");
  const token = randomBytes(24).toString("base64url");
  await db.$transaction(async (tx) => {
    await tx.application.update({ where: { id: a.id }, data: { questionnaireToken: token, status: "QUESTIONNAIRE_PENDING" } });
    if (!a.vacancy.questionnaireId) await tx.jobVacancy.update({ where: { id: a.vacancyId }, data: { questionnaireId: qId } });
    if (a.status !== "QUESTIONNAIRE_PENDING") await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: "QUESTIONNAIRE_PENDING", note: "Enlace de cuestionario generado", userId: ctx.user.id } });
    await audit(ctx, { action: "SEND_QUESTIONNAIRE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId }, tx);
  });
  return { token };
}

export async function publicQuestionnaire(token: string) {
  const a = await db.application.findUnique({ where: { questionnaireToken: token }, include: { vacancy: true } });
  if (!a || a.status !== "QUESTIONNAIRE_PENDING" || !a.vacancy.questionnaireId) return null;
  const q = await db.questionnaire.findUnique({
    where: { id: a.vacancy.questionnaireId },
    include: { questions: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!q) return null;
  return { application: a, questionnaire: q };
}

export async function submitQuestionnaire(input: z.infer<typeof publicQuestionnaireSchema>, ip: string | null) {
  await enforce(`questionnaire:${ip ?? "unknown"}`, 20, 3600);
  const data = await publicQuestionnaire(input.token);
  if (!data) throw new AppError("El enlace del cuestionario no es válido o ya fue utilizado.");
  const { application: a, questionnaire: q } = data;
  const answers = q.questions.map((qq) => ({ questionId: qq.id, optionId: qq.type === "TEXT" ? null : input.answers[qq.id] ?? null, textAnswer: qq.type === "TEXT" ? input.answers[qq.id] ?? null : null }));
  const result = scoreQuestionnaire(q.questions.map((x) => ({ ...x, weight: x.weight.toString(), options: x.options.map((o) => ({ id: o.id, score: o.score.toString() })) })), answers);
  if (result.missing.length) throw new AppError(`Responda todas las preguntas obligatorias (faltan ${result.missing.length}).`);
  await db.$transaction(async (tx) => {
    await tx.questionnaireResponse.create({
      data: {
        applicationId: a.id, questionnaireId: q.id, totalScore: result.total.toFixed(2), maxScore: result.max.toFixed(2), percentage: result.percentage.toFixed(2),
        answers: { create: result.perQuestion.map((p) => ({ questionId: p.questionId, optionId: p.optionId, textAnswer: p.textAnswer, score: p.score?.toFixed(2) ?? null })) },
      },
    });
    await tx.application.update({ where: { id: a.id }, data: { questionnaireToken: null, status: "IN_EVALUATION" } });
    await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: "QUESTIONNAIRE_PENDING", toStatus: "IN_EVALUATION", note: `Cuestionario respondido: ${result.percentage.toFixed(1)}%` } });
    await tx.auditLog.create({ data: { organizationId: a.organizationId, action: "SUBMIT", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, context: "Cuestionario respondido", ip } });
  });
  await notify(a.organizationId, [a.vacancy.ownerUserId], { type: "QUESTIONNAIRE_SUBMITTED", title: "Cuestionario respondido", body: `${a.firstName} ${a.lastName} — ${a.vacancy.title}`, link: `/reclutamiento/solicitudes/${a.id}` });
}

// ------------------------------------------------------------------ Entrevistas y referencias

export async function saveInterview(ctx: AuthContext, input: z.infer<typeof interviewSchema>, tz: string) {
  const a = await loadApplication(ctx, input.applicationId);
  assertWriteScope(ctx, "recruitment:edit", a.vacancy.branchId);
  if (["REJECTED", "HIRED", "CANCELLED"].includes(a.status)) throw new AppError("La solicitud está cerrada.");
  const scheduledAt = parseDateTimeLocal(input.scheduledAt, tz);
  const data = { scheduledAt, durationMinutes: input.durationMinutes, location: input.location, interviewerUserId: input.interviewerUserId ?? ctx.user.id, guide: input.guide };
  return db.$transaction(async (tx) => {
    const i = input.id
      ? await tx.interview.update({ where: { id: input.id }, data })
      : await tx.interview.create({ data: { applicationId: a.id, ...data, createdById: ctx.user.id } });
    if (!input.id && canTransition(a.status as AppStatus, "INTERVIEW_SCHEDULED")) {
      await tx.application.update({ where: { id: a.id }, data: { status: "INTERVIEW_SCHEDULED" } });
      await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: "INTERVIEW_SCHEDULED", note: "Entrevista programada", userId: ctx.user.id } });
    }
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { interviewId: i.id, scheduledAt }, context: "Entrevista" }, tx);
    await notify(ctx.orgId, [i.interviewerUserId], { type: "INTERVIEW_SCHEDULED", title: "Entrevista asignada", body: a.vacancy.title, link: `/reclutamiento/solicitudes/${a.id}`, entityType: "Interview", entityId: i.id, dedupeKey: `interview:${i.id}:${scheduledAt.toISOString()}` }, tx);
    return { id: i.id };
  });
}

export async function recordInterviewResult(ctx: AuthContext, input: z.infer<typeof interviewResultSchema>) {
  const i = await db.interview.findFirst({ where: { id: input.id, application: { organizationId: ctx.orgId } }, include: { application: { include: { vacancy: true } } } });
  if (!i) throw new NotFoundError();
  assertWriteScope(ctx, "recruitment:edit", i.application.vacancy.branchId);
  const raw = input as Record<string, unknown>;
  const scores = INTERVIEW_CRITERIA.map((c, idx) => ({ criterion: c, score: Number(raw[`score${idx}`] || 0) })).filter((s) => s.score >= 1 && s.score <= 5);
  const overall = scores.length ? (scores.reduce((t, s) => t + s.score, 0) / scores.length).toFixed(2) : null;
  await db.$transaction(async (tx) => {
    await tx.interviewScore.deleteMany({ where: { interviewId: i.id } });
    if (scores.length) await tx.interviewScore.createMany({ data: scores.map((s) => ({ interviewId: i.id, ...s })) });
    await tx.interview.update({ where: { id: i.id }, data: { status: input.status, notes: input.notes, recommendation: input.recommendation ?? null, overallScore: overall } });
    const a = i.application;
    if (input.status === "COMPLETED" && a.status === "INTERVIEW_SCHEDULED") {
      await tx.application.update({ where: { id: a.id }, data: { status: "IN_EVALUATION" } });
      await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: a.status, toStatus: "IN_EVALUATION", note: "Entrevista realizada", userId: ctx.user.id } });
    }
    await audit(ctx, { action: "UPDATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { interviewId: i.id, status: input.status, overall }, context: "Resultado de entrevista" }, tx);
  });
}

export async function saveReference(ctx: AuthContext, input: z.infer<typeof referenceSchema>) {
  const a = await loadApplication(ctx, input.applicationId);
  assertWriteScope(ctx, "recruitment:edit", a.vacancy.branchId);
  const verified = input.result !== "PENDING";
  const data = { name: input.name, company: input.company, relationship: input.relationship, phone: input.phone, email: input.email, result: input.result, notes: input.notes, ...(verified ? { verifiedAt: new Date(), verifiedById: ctx.user.id } : {}) };
  return db.$transaction(async (tx) => {
    const r = input.id ? await tx.jobReference.update({ where: { id: input.id }, data }) : await tx.jobReference.create({ data: { applicationId: a.id, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { reference: r.name, result: r.result }, context: "Referencia laboral" }, tx);
    return { id: r.id };
  });
}

// ------------------------------------------------------------------ Contratación

export async function hireApplicant(ctx: AuthContext, input: z.infer<typeof hireSchema>) {
  const a = await db.application.findFirst({ where: { id: input.applicationId, organizationId: ctx.orgId }, include: { vacancy: true, employee: true } });
  if (!a) throw new NotFoundError();
  authorize(ctx, "recruitment:hire", a.vacancy.branchId);
  authorize(ctx, "hr:create", a.vacancy.branchId);
  if (a.status !== "SELECTED") throw new AppError("Solo se puede contratar a un candidato en estado «Seleccionado».");
  if (a.employee) throw new AppError("Esta solicitud ya fue convertida en empleado.");
  return db.$transaction(async (tx) => {
    const emp = await createEmployee(ctx, {
      firstName: a.firstName, lastName: a.lastName, secondLastName: null, employeeNumber: null, birthDate: null, email: a.email, phone: a.phone, address: null,
      emergencyContactName: null, emergencyContactPhone: null, emergencyRelation: null, rfc: null, curp: null, nss: null,
      branchId: a.vacancy.branchId, departmentId: input.departmentId ?? a.vacancy.departmentId, positionId: input.positionId ?? a.vacancy.positionId, managerId: null,
      hireDate: input.hireDate, employmentType: input.employmentType, salary: input.salary, payPeriod: input.payPeriod ?? null, scheduleNotes: a.vacancy.schedule, applicationId: a.id,
    }, tx);
    await tx.application.update({ where: { id: a.id }, data: { status: "HIRED" } });
    await tx.recruitmentEvent.create({ data: { applicationId: a.id, fromStatus: "SELECTED", toStatus: "HIRED", note: "Contratación registrada; expediente de empleado creado", userId: ctx.user.id } });
    // Los documentos de la solicitud se vinculan también al expediente del empleado
    const docs = await tx.documentLink.findMany({ where: { entityType: "Application", entityId: a.id } });
    for (const d of docs) await tx.documentLink.create({ data: { documentId: d.documentId, entityType: "Employee", entityId: emp.id, role: d.role } });
    // Paso 10: el plan de capacitación se crea solo, con la duración del periodo de prueba (paso 9)
    // y la lista de lo que debe aprender sacada de las responsabilidades de su puesto.
    let trainingPlanId: string | null = null;
    if (can(ctx, TRAINING_EDIT, a.vacancy.branchId)) {
      const plan = await createTrainingPlanTx(ctx, tx, {
        employeeId: emp.id, trainerEmployeeId: null, startDate: input.hireDate, applicationId: a.id,
        duration: a.trialDuration && ["1M", "2M", "3M"].includes(a.trialDuration) ? a.trialDuration : "1M",
        goal: a.trialNotes ? `Periodo de prueba: ${a.trialNotes}` : null,
      });
      trainingPlanId = plan.id;
    }
    const hired = await tx.application.count({ where: { vacancyId: a.vacancyId, status: "HIRED" } });
    if (hired >= a.vacancy.openings) await tx.jobVacancy.update({ where: { id: a.vacancyId }, data: { status: "FILLED" } });
    await audit(ctx, { action: "HIRE", entityType: "Application", entityId: a.id, branchId: a.vacancy.branchId, after: { employeeId: emp.id } }, tx);
    return { employeeId: emp.id, trainingPlanId };
  });
}

// ------------------------------------------------------------------ Cuestionarios (configuración)

export async function saveQuestionnaire(ctx: AuthContext, input: z.infer<typeof questionnaireSchema>) {
  authorize(ctx, "recruitment:edit", null, "Los cuestionarios son configuración corporativa.");
  if (input.positionId && !(await db.position.findFirst({ where: { id: input.positionId, organizationId: ctx.orgId } }))) throw new AppError("Puesto inválido.");
  if (input.id && !(await db.questionnaire.findFirst({ where: { id: input.id, organizationId: ctx.orgId } }))) throw new NotFoundError();
  const data = { name: input.name, description: input.description, isActive: input.isActive, formUrl: input.formUrl, positionId: input.positionId };
  return db.$transaction(async (tx) => {
    const q = input.id
      ? await tx.questionnaire.update({ where: { id: input.id }, data })
      : await tx.questionnaire.create({ data: { organizationId: ctx.orgId, ...data } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Questionnaire", entityId: q.id, after: { name: q.name, isActive: q.isActive } }, tx);
    return { id: q.id };
  });
}

export function parseOptions(text: string | null | undefined) {
  const lines = (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.map((l, i) => {
    const idx = l.lastIndexOf("|");
    if (idx < 0) throw new AppError(`Línea ${i + 1}: use el formato «texto | puntaje».`);
    const label = l.slice(0, idx).trim();
    const score = l.slice(idx + 1).trim();
    if (!label || !/^\d{1,3}(\.\d{1,2})?$/.test(score)) throw new AppError(`Línea ${i + 1}: texto o puntaje inválido.`);
    return { label, score, sortOrder: i };
  });
}

export async function saveQuestion(ctx: AuthContext, input: z.infer<typeof questionSchema>) {
  authorize(ctx, "recruitment:edit", null);
  const q = await db.questionnaire.findFirst({ where: { id: input.questionnaireId, organizationId: ctx.orgId } });
  if (!q) throw new NotFoundError();
  const opts = input.type === "TEXT" ? [] : parseOptions(input.optionsText);
  if (input.type !== "TEXT" && opts.length < 2) throw new AppError("Defina al menos dos opciones de respuesta.", 400, { optionsText: ["Mínimo dos opciones"] });
  return db.$transaction(async (tx) => {
    const data = { criterion: input.criterion, text: input.text, type: input.type, weight: input.weight, required: input.required, isActive: input.isActive };
    let id = input.id;
    if (id) {
      const answered = await tx.questionnaireAnswer.count({ where: { questionId: id } });
      await tx.questionnaireQuestion.update({ where: { id }, data });
      // Si ya hay respuestas, las opciones existentes se conservan para no alterar resultados históricos
      if (answered === 0) {
        await tx.questionnaireOption.deleteMany({ where: { questionId: id } });
        await tx.questionnaireOption.createMany({ data: opts.map((o) => ({ questionId: id!, ...o })) });
      }
    } else {
      const count = await tx.questionnaireQuestion.count({ where: { questionnaireId: q.id } });
      const created = await tx.questionnaireQuestion.create({ data: { questionnaireId: q.id, ...data, sortOrder: count, options: { create: opts } } });
      id = created.id;
    }
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Questionnaire", entityId: q.id, after: { questionId: id, text: input.text, isActive: input.isActive } }, tx);
    return { id };
  });
}
