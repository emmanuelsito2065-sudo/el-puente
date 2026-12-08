"use server";
import { action, toActionError, type ActionResult } from "@/server/action";
import { requireActionContext } from "@/server/context";
import { idOnly } from "@/modules/common-schemas";
import { setEmployeePhoto, removeEmployeePhoto } from "@/modules/hr/photo";
import { createEmployeeSchema, updateEmployeeSchema, terminateSchema, statusSchema, historyEventSchema, trainingSchema } from "@/modules/hr/schemas";
import { rehireSchema } from "@/modules/hr/extra-schemas";
import { createEmployee, updateEmployee, terminateEmployee, setEmployeeStatus, addHistoryEvent, addTraining, rehireEmployee } from "@/modules/hr/service";

export const createEmployeeAction = action(createEmployeeSchema, async (i, ctx) => createEmployee(ctx, i));
export const updateEmployeeAction = action(updateEmployeeSchema, async (i, ctx) => updateEmployee(ctx, i));
export const terminateEmployeeAction = action(terminateSchema, async (i, ctx) => terminateEmployee(ctx, i));
export const setEmployeeStatusAction = action(statusSchema, async (i, ctx) => setEmployeeStatus(ctx, i));
export const addHistoryEventAction = action(historyEventSchema, async (i, ctx) => addHistoryEvent(ctx, i));
export const addTrainingAction = action(trainingSchema, async (i, ctx) => addTraining(ctx, i));
export const rehireEmployeeAction = action(rehireSchema, async (i, ctx) => rehireEmployee(ctx, i));

/** Foto del colaborador (FormData: file, employeeId). */
export async function uploadEmployeePhotoAction(fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Seleccione una imagen." };
    await setEmployeePhoto(ctx, String(fd.get("employeeId") ?? ""), file);
    return { ok: true, message: "Foto actualizada." };
  } catch (e) {
    return toActionError(e);
  }
}
export const removeEmployeePhotoAction = action(idOnly, async (i, ctx) => removeEmployeePhoto(ctx, i.id));
