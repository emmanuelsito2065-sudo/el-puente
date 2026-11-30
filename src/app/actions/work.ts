"use server";
import { action } from "@/server/action";
import { getSetting } from "@/server/services/settings";
import { idOnly } from "@/modules/common-schemas";
import {
  projectSchema, taskSchema, taskStatusSchema, commentSchema, meetingSchema, meetingStatusSchema, minuteSchema, agreementSchema, agreementToTaskSchema,
  calendarEventSchema, calendarCategorySchema, reminderSchema, archiveTaskSchema,
} from "@/modules/work/schemas";
import {
  saveProject, saveTask, setTaskStatus, addComment, archiveTask, saveMeeting, setMeetingStatus, saveMinute, addAgreement, agreementToTask,
  saveCalendarEvent, archiveCalendarEvent, saveCalendarCategory, createReminder,
} from "@/modules/work/service";

async function tzOf(orgId: string, branchId: string | null) {
  return getSetting(orgId, "general.timezone", branchId);
}

export const saveProjectAction = action(projectSchema, async (i, ctx) => saveProject(ctx, i));
export const saveTaskAction = action(taskSchema, async (i, ctx) => saveTask(ctx, i, await tzOf(ctx.orgId, ctx.activeBranchId)));
export const setTaskStatusAction = action(taskStatusSchema, async (i, ctx) => setTaskStatus(ctx, i));
export const addCommentAction = action(commentSchema, async (i, ctx) => addComment(ctx, i));
export const archiveTaskAction = action(archiveTaskSchema, async (i, ctx) => archiveTask(ctx, i.id));
export const saveMeetingAction = action(meetingSchema, async (i, ctx) => saveMeeting(ctx, i, await tzOf(ctx.orgId, ctx.activeBranchId)));
export const setMeetingStatusAction = action(meetingStatusSchema, async (i, ctx) => setMeetingStatus(ctx, i));
export const saveMinuteAction = action(minuteSchema, async (i, ctx) => saveMinute(ctx, i));
export const addAgreementAction = action(agreementSchema, async (i, ctx) => addAgreement(ctx, i));
export const agreementToTaskAction = action(agreementToTaskSchema, async (i, ctx) => agreementToTask(ctx, i.id));
export const saveCalendarEventAction = action(calendarEventSchema, async (i, ctx) => saveCalendarEvent(ctx, i, await tzOf(ctx.orgId, ctx.activeBranchId)));
export const archiveCalendarEventAction = action(idOnly, async (i, ctx) => archiveCalendarEvent(ctx, i.id));
export const saveCalendarCategoryAction = action(calendarCategorySchema, async (i, ctx) => saveCalendarCategory(ctx, i));
export const createReminderAction = action(reminderSchema, async (i, ctx) => createReminder(ctx, i, await tzOf(ctx.orgId, ctx.activeBranchId)));
