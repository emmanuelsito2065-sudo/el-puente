"use server";
import { action } from "@/server/action";
import { shiftSchema, assignmentSchema, bulkAssignSchema, dayOffSchema, decideDayOffSchema, cancelAssignmentSchema } from "@/modules/schedules/schemas";
import { saveShift, saveAssignment, bulkAssign, requestDayOff, decideDayOff, cancelAssignment } from "@/modules/schedules/service";

export const saveShiftAction = action(shiftSchema, async (i, ctx) => saveShift(ctx, i));
export const saveAssignmentAction = action(assignmentSchema, async (i, ctx) => {
  const r = await saveAssignment(ctx, i);
  return r;
});
export const bulkAssignAction = action(bulkAssignSchema, async (i, ctx) => bulkAssign(ctx, i));
export const cancelAssignmentAction = action(cancelAssignmentSchema, async (i, ctx) => cancelAssignment(ctx, i));
export const requestDayOffAction = action(dayOffSchema, async (i, ctx) => requestDayOff(ctx, i));
export const decideDayOffAction = action(decideDayOffSchema, async (i, ctx) => decideDayOff(ctx, i));
