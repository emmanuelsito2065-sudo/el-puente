"use server";
import { action } from "@/server/action";
import { settingFormSchema, settingResetSchema } from "@/modules/settings/schemas";
import { setSetting, resetBranchSetting } from "@/server/services/settings";

export const setSettingAction = action(settingFormSchema, async (i, ctx) => setSetting(ctx, i));
export const resetSettingAction = action(settingResetSchema, async (i, ctx) => resetBranchSetting(ctx, i));
