/**
 * Productividad: proyectos, tareas (con subtareas, colaboradores y comentarios), reuniones y minutas
 * (acuerdos convertibles en tareas reales), calendario y recordatorios.
 */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, can } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { notify } from "@/server/services/notifications";
import { parseBranchField } from "@/server/services/lookups";
import { parseDateOnly, parseDateTimeLocal } from "@/lib/dates";
import type {
  projectSchema, taskSchema, taskStatusSchema, commentSchema, meetingSchema, meetingStatusSchema, minuteSchema, agreementSchema,
  calendarEventSchema, calendarCategorySchema, reminderSchema,
} from "./schemas";

const d = (s: string | null | undefined) => (s ? parseDateOnly(s) : null);

// ---------------------------------------------------------------- Proyectos

export async function saveProject(ctx: AuthContext, input: z.infer<typeof projectSchema>) {
  const branchId = parseBranchField(input.branchId);
  if (input.id) {
    const prev = await db.project.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "tasks:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "tasks:edit" : "tasks:create", branchId);
  const data = { name: input.name, description: input.description, ownerUserId: input.ownerUserId ?? ctx.user.id, branchId, status: input.status, startDate: d(input.startDate), dueDate: d(input.dueDate), budget: input.budget, objectiveId: input.objectiveId, actionPlanId: input.actionPlanId };
  return db.$transaction(async (tx) => {
    const p = input.id ? await tx.project.update({ where: { id: input.id }, data }) : await tx.project.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Project", entityId: p.id, branchId, after: { name: p.name, status: p.status } }, tx);
    return { id: p.id };
  });
}

// ---------------------------------------------------------------- Tareas

/** Un usuario puede modificar una tarea si es responsable, colaborador, creador, o tiene tasks:manage_all en el ámbito. */
export function canWorkOnTask(ctx: AuthContext, t: { branchId: string | null; assigneeUserId: string | null; createdById: string | null; collaborators?: { userId: string }[] }) {
  if (can(ctx, "tasks:manage_all", t.branchId)) return true;
  if (!can(ctx, "tasks:edit", t.branchId) && !can(ctx, "tasks:view", t.branchId)) return false;
  return t.assigneeUserId === ctx.user.id || t.createdById === ctx.user.id || !!t.collaborators?.some((c) => c.userId === ctx.user.id);
}

export async function createTaskTx(tx: Tx, ctx: AuthContext, data: { title: string; description?: string | null; branchId: string | null; assigneeUserId?: string | null; dueDate?: Date | null; priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT"; projectId?: string | null; parentTaskId?: string | null; objectiveId?: string | null; procedureId?: string | null; startDate?: Date | null }, context?: string) {
  const t = await tx.task.create({ data: { organizationId: ctx.orgId, priority: "MEDIUM", ...data, createdById: ctx.user.id } });
  await audit(ctx, { action: "CREATE", entityType: "Task", entityId: t.id, branchId: t.branchId, after: { title: t.title, assignee: t.assigneeUserId }, context }, tx);
  if (t.assigneeUserId && t.assigneeUserId !== ctx.user.id) await notify(ctx.orgId, [t.assigneeUserId], { type: "TASK_ASSIGNED", priority: t.priority === "URGENT" ? "URGENT" : t.priority === "HIGH" ? "HIGH" : "NORMAL", title: `Nueva tarea asignada: ${t.title}`, link: `/tareas/${t.id}`, entityType: "Task", entityId: t.id, dedupeKey: `task-assign:${t.id}:${t.assigneeUserId}` }, tx);
  return t;
}

export async function saveTask(ctx: AuthContext, input: z.infer<typeof taskSchema>, tz: string) {
  const branchId = parseBranchField(input.branchId);
  const dueDate = input.dueDate ? parseDateTimeLocal(input.dueDate, tz) : null;
  if (input.projectId) {
    const p = await db.project.findFirst({ where: { id: input.projectId, organizationId: ctx.orgId } });
    if (!p) throw new AppError("Proyecto inválido.");
  }
  if (input.parentTaskId) {
    const parent = await db.task.findFirst({ where: { id: input.parentTaskId, organizationId: ctx.orgId } });
    if (!parent) throw new AppError("Tarea superior inválida.");
    if (parent.parentTaskId) throw new AppError("Solo se permite un nivel de subtareas.");
    if (input.id && parent.id === input.id) throw new AppError("Una tarea no puede ser subtarea de sí misma.");
  }
  const users = input.collaboratorIds.length ? await db.user.findMany({ where: { id: { in: input.collaboratorIds }, organizationId: ctx.orgId }, select: { id: true } }) : [];
  if (!input.id) {
    assertWriteScope(ctx, "tasks:create", branchId);
    return db.$transaction(async (tx) => {
      const t = await createTaskTx(tx, ctx, { title: input.title, description: input.description, branchId, projectId: input.projectId, parentTaskId: input.parentTaskId, objectiveId: input.objectiveId, procedureId: input.procedureId, priority: input.priority, assigneeUserId: input.assigneeUserId, startDate: d(input.startDate), dueDate });
      if (users.length) await tx.taskCollaborator.createMany({ data: users.map((u) => ({ taskId: t.id, userId: u.id })) });
      await notify(ctx.orgId, users.map((u) => u.id).filter((u) => u !== ctx.user.id), { type: "TASK_COLLABORATOR", title: `Lo agregaron como colaborador: ${t.title}`, link: `/tareas/${t.id}` }, tx);
      return { id: t.id };
    });
  }
  const prev = await db.task.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { collaborators: true } });
  if (!prev) throw new NotFoundError();
  if (!canWorkOnTask(ctx, prev)) throw new ForbiddenError("Solo el responsable, colaboradores, quien la creó o un supervisor pueden editar esta tarea.");
  assertWriteScope(ctx, "tasks:edit", branchId);
  return db.$transaction(async (tx) => {
    const t = await tx.task.update({ where: { id: prev.id }, data: { title: input.title, description: input.description, branchId, projectId: input.projectId, parentTaskId: input.parentTaskId, objectiveId: input.objectiveId, procedureId: input.procedureId, priority: input.priority, assigneeUserId: input.assigneeUserId, startDate: d(input.startDate), dueDate } });
    await tx.taskCollaborator.deleteMany({ where: { taskId: t.id } });
    if (users.length) await tx.taskCollaborator.createMany({ data: users.map((u) => ({ taskId: t.id, userId: u.id })) });
    await audit(ctx, { action: "UPDATE", entityType: "Task", entityId: t.id, branchId, before: { assignee: prev.assigneeUserId, due: prev.dueDate }, after: { assignee: t.assigneeUserId, due: t.dueDate, priority: t.priority } }, tx);
    if (t.assigneeUserId && t.assigneeUserId !== prev.assigneeUserId && t.assigneeUserId !== ctx.user.id) await notify(ctx.orgId, [t.assigneeUserId], { type: "TASK_ASSIGNED", title: `Tarea asignada: ${t.title}`, link: `/tareas/${t.id}`, dedupeKey: `task-assign:${t.id}:${t.assigneeUserId}` }, tx);
    return { id: t.id };
  });
}

export async function setTaskStatus(ctx: AuthContext, input: z.infer<typeof taskStatusSchema>) {
  const t = await db.task.findFirst({ where: { id: input.id, organizationId: ctx.orgId }, include: { collaborators: true, subtasks: true } });
  if (!t) throw new NotFoundError();
  if (!canWorkOnTask(ctx, t)) throw new ForbiddenError();
  if (input.status === "DONE" && t.subtasks.some((s) => !["DONE", "CANCELLED"].includes(s.status))) throw new AppError("Hay subtareas abiertas; termínelas o cancélelas primero.");
  const progress = input.status === "DONE" ? 100 : input.progress !== undefined && input.progress !== "" ? Math.max(0, Math.min(100, Number(input.progress))) : t.progress;
  await db.$transaction(async (tx) => {
    await tx.task.update({ where: { id: t.id }, data: { status: input.status, progress, completedAt: input.status === "DONE" ? new Date() : null } });
    await audit(ctx, { action: "STATUS", entityType: "Task", entityId: t.id, branchId: t.branchId, before: { status: t.status, progress: t.progress }, after: { status: input.status, progress } }, tx);
    const watchers = [t.createdById, t.assigneeUserId, ...t.collaborators.map((c) => c.userId)].filter((u): u is string => !!u && u !== ctx.user.id);
    if (["DONE", "BLOCKED", "IN_REVIEW"].includes(input.status)) await notify(ctx.orgId, watchers, { type: "TASK_STATUS", title: `Tarea ${input.status === "DONE" ? "terminada" : input.status === "BLOCKED" ? "bloqueada" : "en revisión"}: ${t.title}`, link: `/tareas/${t.id}` }, tx);
  });
}

export async function addComment(ctx: AuthContext, input: z.infer<typeof commentSchema>) {
  const t = await db.task.findFirst({ where: { id: input.taskId, organizationId: ctx.orgId }, include: { collaborators: true } });
  if (!t) throw new NotFoundError();
  if (!canWorkOnTask(ctx, t) && !can(ctx, "tasks:view", t.branchId)) throw new ForbiddenError();
  await db.$transaction(async (tx) => {
    await tx.taskComment.create({ data: { taskId: t.id, userId: ctx.user.id, body: input.body } });
    await audit(ctx, { action: "COMMENT", entityType: "Task", entityId: t.id, branchId: t.branchId }, tx);
    const watchers = [t.createdById, t.assigneeUserId, ...t.collaborators.map((c) => c.userId)].filter((u): u is string => !!u && u !== ctx.user.id);
    await notify(ctx.orgId, watchers, { type: "TASK_COMMENT", title: `Nuevo comentario en: ${t.title}`, link: `/tareas/${t.id}` }, tx);
  });
}

export async function archiveTask(ctx: AuthContext, id: string) {
  const t = await db.task.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!t) throw new NotFoundError();
  assertWriteScope(ctx, "tasks:archive", t.branchId);
  await db.$transaction(async (tx) => {
    await tx.task.update({ where: { id }, data: { archivedAt: new Date() } });
    await audit(ctx, { action: "ARCHIVE", entityType: "Task", entityId: id, branchId: t.branchId }, tx);
  });
}

/** Visibilidad de tareas: con tasks:manage_all ve todo el ámbito; si no, solo las propias o donde colabora. */
export function taskVisibility(ctx: AuthContext, scope: Prisma.TaskWhereInput): Prisma.TaskWhereInput {
  const own: Prisma.TaskWhereInput = { OR: [{ assigneeUserId: ctx.user.id }, { createdById: ctx.user.id }, { collaborators: { some: { userId: ctx.user.id } } }] };
  if (can(ctx, "tasks:manage_all")) return scope;
  return { AND: [scope, own] };
}

// ---------------------------------------------------------------- Reuniones

export async function saveMeeting(ctx: AuthContext, input: z.infer<typeof meetingSchema>, tz: string) {
  const branchId = parseBranchField(input.branchId);
  const startsAt = parseDateTimeLocal(input.startsAt, tz);
  const endsAt = parseDateTimeLocal(input.endsAt, tz);
  if (endsAt <= startsAt) throw new AppError("La hora de término debe ser posterior al inicio.", 400, { endsAt: ["Posterior al inicio"] });
  if (input.id) {
    const prev = await db.meeting.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    assertWriteScope(ctx, "meetings:edit", prev.branchId);
  }
  assertWriteScope(ctx, input.id ? "meetings:edit" : "meetings:create", branchId);
  const users = input.participantIds.length ? await db.user.findMany({ where: { id: { in: input.participantIds }, organizationId: ctx.orgId }, select: { id: true, name: true } }) : [];
  const externals = (input.externalParticipants ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return db.$transaction(async (tx) => {
    const data = { title: input.title, objective: input.objective, agenda: input.agenda, startsAt, endsAt, location: input.location, organizerUserId: input.organizerUserId ?? ctx.user.id, branchId };
    const m = input.id ? await tx.meeting.update({ where: { id: input.id }, data }) : await tx.meeting.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    await tx.meetingParticipant.deleteMany({ where: { meetingId: m.id } });
    await tx.meetingParticipant.createMany({ data: [...users.map((u) => ({ meetingId: m.id, userId: u.id, name: u.name })), ...externals.map((n) => ({ meetingId: m.id, name: n }))] });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "Meeting", entityId: m.id, branchId, after: { title: m.title, startsAt, participants: users.length + externals.length } }, tx);
    await notify(ctx.orgId, users.map((u) => u.id).filter((u) => u !== ctx.user.id), { type: "MEETING", title: `Reunión: ${m.title}`, body: startsAt.toISOString(), link: `/reuniones/${m.id}`, entityType: "Meeting", entityId: m.id, dedupeKey: `meeting:${m.id}:${startsAt.toISOString()}` }, tx);
    return { id: m.id };
  });
}

async function loadMeeting(ctx: AuthContext, id: string) {
  const m = await db.meeting.findFirst({ where: { id, organizationId: ctx.orgId }, include: { minute: true } });
  if (!m) throw new NotFoundError();
  assertWriteScope(ctx, "meetings:edit", m.branchId);
  return m;
}

export async function setMeetingStatus(ctx: AuthContext, input: z.infer<typeof meetingStatusSchema>) {
  const m = await loadMeeting(ctx, input.id);
  await db.$transaction(async (tx) => {
    await tx.meeting.update({ where: { id: m.id }, data: { status: input.status } });
    await audit(ctx, { action: "STATUS", entityType: "Meeting", entityId: m.id, branchId: m.branchId, after: { status: input.status }, context: input.reason }, tx);
  });
}

export async function saveMinute(ctx: AuthContext, input: z.infer<typeof minuteSchema>) {
  const m = await loadMeeting(ctx, input.meetingId);
  if (m.status === "CANCELLED") throw new AppError("La reunión fue cancelada.");
  await db.$transaction(async (tx) => {
    if (m.minute) await tx.meetingMinute.update({ where: { id: m.minute.id }, data: { topics: input.topics, decisions: input.decisions, notes: input.notes } });
    else await tx.meetingMinute.create({ data: { meetingId: m.id, topics: input.topics, decisions: input.decisions, notes: input.notes, createdById: ctx.user.id } });
    await tx.meetingParticipant.updateMany({ where: { meetingId: m.id }, data: { attended: false } });
    if (input.attendedIds.length) await tx.meetingParticipant.updateMany({ where: { meetingId: m.id, id: { in: input.attendedIds } }, data: { attended: true } });
    await tx.meeting.update({ where: { id: m.id }, data: { status: "HELD" } });
    await audit(ctx, { action: m.minute ? "UPDATE" : "CREATE", entityType: "Meeting", entityId: m.id, branchId: m.branchId, context: "Minuta" }, tx);
  });
}

export async function addAgreement(ctx: AuthContext, input: z.infer<typeof agreementSchema>) {
  const m = await loadMeeting(ctx, input.meetingId);
  if (!m.minute) throw new AppError("Registre primero la minuta de la reunión.");
  return db.$transaction(async (tx) => {
    const a = await tx.meetingAgreement.create({ data: { minuteId: m.minute!.id, description: input.description, responsibleUserId: input.responsibleUserId, dueDate: d(input.dueDate) } });
    if (input.createTask) {
      const t = await createTaskTx(tx, ctx, { title: input.description.slice(0, 300), description: `Acuerdo de la reunión «${m.title}».`, branchId: m.branchId, assigneeUserId: input.responsibleUserId, dueDate: a.dueDate }, `Acuerdo de reunión ${m.id}`);
      await tx.meetingAgreement.update({ where: { id: a.id }, data: { taskId: t.id } });
    }
    await audit(ctx, { action: "CREATE", entityType: "Meeting", entityId: m.id, branchId: m.branchId, after: { agreement: a.description, task: input.createTask } }, tx);
    return { id: a.id };
  });
}

export async function agreementToTask(ctx: AuthContext, id: string) {
  const a = await db.meetingAgreement.findFirst({ where: { id, minute: { meeting: { organizationId: ctx.orgId } } }, include: { minute: { include: { meeting: true } } } });
  if (!a) throw new NotFoundError();
  if (a.taskId) throw new AppError("Este acuerdo ya tiene una tarea.");
  const m = a.minute.meeting;
  assertWriteScope(ctx, "tasks:create", m.branchId);
  await db.$transaction(async (tx) => {
    const t = await createTaskTx(tx, ctx, { title: a.description.slice(0, 300), description: `Acuerdo de la reunión «${m.title}».`, branchId: m.branchId, assigneeUserId: a.responsibleUserId, dueDate: a.dueDate }, `Acuerdo de reunión ${m.id}`);
    await tx.meetingAgreement.update({ where: { id: a.id }, data: { taskId: t.id } });
  });
}

// ---------------------------------------------------------------- Calendario

export async function saveCalendarEvent(ctx: AuthContext, input: z.infer<typeof calendarEventSchema>, tz: string) {
  const branchId = parseBranchField(input.branchId);
  const startsAt = parseDateTimeLocal(input.startsAt, tz);
  const endsAt = parseDateTimeLocal(input.endsAt, tz);
  if (endsAt < startsAt) throw new AppError("El fin debe ser posterior al inicio.");
  if (input.id) {
    const prev = await db.calendarEvent.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!prev) throw new NotFoundError();
    if (prev.createdById !== ctx.user.id) assertWriteScope(ctx, "calendar:edit", prev.branchId);
  } else assertWriteScope(ctx, "calendar:create", branchId);
  if (input.categoryId && !(await db.calendarCategory.findFirst({ where: { id: input.categoryId, organizationId: ctx.orgId } }))) throw new AppError("Categoría inválida.");
  return db.$transaction(async (tx) => {
    const data = { title: input.title, description: input.description, startsAt, endsAt, allDay: input.allDay, categoryId: input.categoryId, branchId, recurrence: input.recurrence, recurrenceUntil: d(input.recurrenceUntil), visibility: input.visibility };
    const e = input.id ? await tx.calendarEvent.update({ where: { id: input.id }, data }) : await tx.calendarEvent.create({ data: { organizationId: ctx.orgId, ...data, createdById: ctx.user.id } });
    const mins = Number(input.remindMinutes || 0);
    if (mins > 0) {
      await tx.reminder.updateMany({ where: { entityType: "CalendarEvent", entityId: e.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      await tx.reminder.create({ data: { organizationId: ctx.orgId, userId: ctx.user.id, entityType: "CalendarEvent", entityId: e.id, message: `Recordatorio: ${e.title}`, remindAt: new Date(startsAt.getTime() - mins * 60000) } });
    }
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "CalendarEvent", entityId: e.id, branchId, after: { title: e.title, startsAt } }, tx);
    return { id: e.id };
  });
}

export async function archiveCalendarEvent(ctx: AuthContext, id: string) {
  const e = await db.calendarEvent.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  if (e.createdById !== ctx.user.id) assertWriteScope(ctx, "calendar:edit", e.branchId);
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.update({ where: { id }, data: { archivedAt: new Date() } });
    await tx.reminder.updateMany({ where: { entityType: "CalendarEvent", entityId: id, status: "PENDING" }, data: { status: "CANCELLED" } });
    await audit(ctx, { action: "ARCHIVE", entityType: "CalendarEvent", entityId: id, branchId: e.branchId }, tx);
  });
}

export async function saveCalendarCategory(ctx: AuthContext, input: z.infer<typeof calendarCategorySchema>) {
  assertWriteScope(ctx, "calendar:edit", null);
  return db.$transaction(async (tx) => {
    const c = input.id
      ? await tx.calendarCategory.update({ where: { id: input.id }, data: { name: input.name, color: input.color } })
      : await tx.calendarCategory.create({ data: { organizationId: ctx.orgId, key: `CUSTOM_${Date.now()}`, name: input.name, color: input.color } });
    await audit(ctx, { action: input.id ? "UPDATE" : "CREATE", entityType: "CalendarCategory", entityId: c.id, after: { name: c.name, color: c.color } }, tx);
    return { id: c.id };
  });
}

export async function createReminder(ctx: AuthContext, input: z.infer<typeof reminderSchema>, tz: string) {
  const remindAt = parseDateTimeLocal(input.remindAt, tz);
  if (remindAt < new Date()) throw new AppError("La fecha del recordatorio ya pasó.");
  const r = await db.reminder.create({ data: { organizationId: ctx.orgId, userId: ctx.user.id, message: input.message, remindAt, entityType: input.entityType, entityId: input.entityId } });
  return { id: r.id };
}
