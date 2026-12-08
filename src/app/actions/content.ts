"use server";
import { action, toActionError, type ActionResult } from "@/server/action";
import { campaignSchema, commercialDateSchema, procedureSchema, procedureOverrideSchema, procedureStatusSchema } from "@/modules/content/schemas";
import { saveCampaign, saveCommercialDate, saveProcedure, createOverride, setProcedureStatus, attachStepImage } from "@/modules/content/service";
import { requireActionContext } from "@/server/context";

export const saveCampaignAction = action(campaignSchema, async (i, ctx) => saveCampaign(ctx, i));
export const saveCommercialDateAction = action(commercialDateSchema, async (i, ctx) => saveCommercialDate(ctx, i));
export const saveProcedureAction = action(procedureSchema, async (i, ctx) => saveProcedure(ctx, i));
export const createOverrideAction = action(procedureOverrideSchema, async (i, ctx) => createOverride(ctx, i));
export const setProcedureStatusAction = action(procedureStatusSchema, async (i, ctx) => setProcedureStatus(ctx, i));

export async function attachStepImageAction(fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Seleccione una foto." };
    await attachStepImage(ctx, String(fd.get("procedureId") ?? ""), Number(fd.get("order") ?? 0), file);
    return { ok: true, message: "Foto agregada al paso." };
  } catch (e) {
    return toActionError(e);
  }
}
