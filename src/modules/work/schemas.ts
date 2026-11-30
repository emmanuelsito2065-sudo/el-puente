import { z } from "zod";
import { reqStr, optStr, optId, optDate, optMoney, optDateTime, dateTimeStr, intStr, boolish } from "@/lib/zod-helpers";

const scope = z.string().min(1, "Seleccione el ámbito.");

export const projectSchema = z.object({
  id: z.string().optional(), name: reqStr("El nombre", 200), description: optStr(5000), ownerUserId: optId, branchId: scope,
  status: z.enum(["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"]), startDate: optDate, dueDate: optDate, budget: optMoney, objectiveId: optId, actionPlanId: optId,
});

export const taskSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 300), description: optStr(10000), branchId: scope, projectId: optId, parentTaskId: optId,
  objectiveId: optId, procedureId: optId, priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]), assigneeUserId: optId, startDate: optDate, dueDate: optDateTime,
  collaboratorIds: z.array(z.string()).default([]),
});

export const taskStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "DONE", "CANCELLED"]), progress: z.union([z.string(), z.number()]).optional() });
export const commentSchema = z.object({ taskId: z.string().min(1), body: reqStr("El comentario", 5000) });

export const meetingSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 200), objective: optStr(2000), agenda: optStr(10000), startsAt: dateTimeStr, endsAt: dateTimeStr,
  location: optStr(200), organizerUserId: optId, branchId: scope, participantIds: z.array(z.string()).default([]), externalParticipants: optStr(1000),
});
export const meetingStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["SCHEDULED", "HELD", "CANCELLED"]), reason: z.string().optional() });
export const minuteSchema = z.object({ meetingId: z.string().min(1), topics: reqStr("Los temas tratados", 20000), decisions: optStr(10000), notes: optStr(10000), attendedIds: z.array(z.string()).default([]) });
export const agreementSchema = z.object({ meetingId: z.string().min(1), description: reqStr("El acuerdo", 2000), responsibleUserId: optId, dueDate: optDate, createTask: boolish });
export const agreementToTaskSchema = z.object({ id: z.string().min(1) });

export const calendarEventSchema = z.object({
  id: z.string().optional(), title: reqStr("El título", 200), description: optStr(3000), startsAt: dateTimeStr, endsAt: dateTimeStr, allDay: boolish,
  categoryId: optId, branchId: scope, recurrence: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]), recurrenceUntil: optDate,
  visibility: z.enum(["BRANCH", "PRIVATE"]), remindMinutes: z.union([z.string(), z.number()]).optional().nullable(),
});
export const calendarCategorySchema = z.object({ id: z.string().optional(), name: reqStr("El nombre", 80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido.") });
export const reminderSchema = z.object({ message: reqStr("El mensaje", 500), remindAt: dateTimeStr, entityType: z.string().optional(), entityId: z.string().optional() });
export const archiveTaskSchema = z.object({ id: z.string().min(1) });
export const intField = intStr;
