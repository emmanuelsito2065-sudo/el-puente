"use server";
import { action, type ActionResult } from "@/server/action";
import { requireActionContext } from "@/server/context";
import { toActionError } from "@/server/action";
import { trainingPlanSchema, planItemSchema, toggleItemSchema, idSchema, planEvaluationSchema, planTrainerSchema, materialSchema } from "@/modules/training/schemas";
import {
  createTrainingPlan, savePlanItem, deletePlanItem, toggleItem, evaluatePlan, cancelPlan, updatePlanTrainer, saveMaterial, attachMaterialFile,
} from "@/modules/training/service";

export const createTrainingPlanAction = action(trainingPlanSchema, async (i, ctx) => createTrainingPlan(ctx, i));
export const savePlanItemAction = action(planItemSchema, async (i, ctx) => savePlanItem(ctx, i));
export const deletePlanItemAction = action(idSchema, async (i, ctx) => deletePlanItem(ctx, i.id));
export const toggleItemAction = action(toggleItemSchema, async (i, ctx) => toggleItem(ctx, i.id, i.done));
export const evaluatePlanAction = action(planEvaluationSchema, async (i, ctx) => evaluatePlan(ctx, i));
export const cancelPlanAction = action(idSchema, async (i, ctx) => cancelPlan(ctx, i.id));
export const updatePlanTrainerAction = action(planTrainerSchema, async (i, ctx) => updatePlanTrainer(ctx, i));
export const saveMaterialAction = action(materialSchema, async (i, ctx) => saveMaterial(ctx, i));

export async function attachMaterialFileAction(fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Seleccione un archivo." };
    await attachMaterialFile(ctx, String(fd.get("materialId") ?? ""), file);
    return { ok: true, message: "Archivo adjuntado." };
  } catch (e) {
    return toActionError(e);
  }
}
