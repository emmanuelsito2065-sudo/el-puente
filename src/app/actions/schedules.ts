"use server";
import { action } from "@/server/action";
import {
  shiftSchema, assignmentSchema, bulkAssignSchema, dayOffSchema, decideDayOffSchema, cancelAssignmentSchema,
  cellSchema, copyWeekSchema, planMonthSchema, branchHoursSchema, coverageRuleSchema, shiftTemplateSchema, branchOnlySchema, ruleIdSchema,
} from "@/modules/schedules/schemas";
import { saveShift, saveAssignment, bulkAssign, requestDayOff, decideDayOff, cancelAssignment } from "@/modules/schedules/service";
import { setCell, copyWeek, planMonth, saveBranchHours, saveCoverageRule, deleteCoverageRule, saveShiftTemplate, archiveShiftTemplate, createSuggestedShifts } from "@/modules/schedules/grid";

export const saveShiftAction = action(shiftSchema, async (i, ctx) => saveShift(ctx, i));
export const saveAssignmentAction = action(assignmentSchema, async (i, ctx) => saveAssignment(ctx, i));
export const bulkAssignAction = action(bulkAssignSchema, async (i, ctx) => bulkAssign(ctx, i));
export const cancelAssignmentAction = action(cancelAssignmentSchema, async (i, ctx) => cancelAssignment(ctx, i));
export const requestDayOffAction = action(dayOffSchema, async (i, ctx) => requestDayOff(ctx, i));
export const decideDayOffAction = action(decideDayOffSchema, async (i, ctx) => decideDayOff(ctx, i));

export const setCellAction = action(cellSchema, async (i, ctx) => setCell(ctx, i));
export const copyWeekAction = action(copyWeekSchema, async (i, ctx) => copyWeek(ctx, i));
export const planMonthAction = action(planMonthSchema, async (i, ctx) => planMonth(ctx, i));
export const saveBranchHoursAction = action(branchHoursSchema, async (i, ctx) => saveBranchHours(ctx, i));
export const saveCoverageRuleAction = action(coverageRuleSchema, async (i, ctx) => saveCoverageRule(ctx, i));
export const deleteCoverageRuleAction = action(ruleIdSchema, async (i, ctx) => deleteCoverageRule(ctx, i));
export const saveShiftTemplateAction = action(shiftTemplateSchema, async (i, ctx) => saveShiftTemplate(ctx, i));
export const archiveShiftTemplateAction = action(ruleIdSchema, async (i, ctx) => archiveShiftTemplate(ctx, i));
export const createSuggestedShiftsAction = action(branchOnlySchema, async (i, ctx) => createSuggestedShifts(ctx, i));
