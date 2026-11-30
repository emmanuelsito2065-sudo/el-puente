"use server";
import { action } from "@/server/action";
import { campaignSchema, commercialDateSchema, procedureSchema, procedureOverrideSchema, procedureStatusSchema } from "@/modules/content/schemas";
import { saveCampaign, saveCommercialDate, saveProcedure, createOverride, setProcedureStatus } from "@/modules/content/service";

export const saveCampaignAction = action(campaignSchema, async (i, ctx) => saveCampaign(ctx, i));
export const saveCommercialDateAction = action(commercialDateSchema, async (i, ctx) => saveCommercialDate(ctx, i));
export const saveProcedureAction = action(procedureSchema, async (i, ctx) => saveProcedure(ctx, i));
export const createOverrideAction = action(procedureOverrideSchema, async (i, ctx) => createOverride(ctx, i));
export const setProcedureStatusAction = action(procedureStatusSchema, async (i, ctx) => setProcedureStatus(ctx, i));
