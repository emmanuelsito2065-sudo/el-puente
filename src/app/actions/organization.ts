"use server";
import { action, toActionError, type ActionResult } from "@/server/action";
import { requireActionContext } from "@/server/context";
import { saveLogo, removeLogo } from "@/modules/organization/logo";
import { organizationSchema, branchSchema, branchStatusSchema, logoTargetSchema } from "@/modules/organization/schemas";
import { updateOrganization, saveBranch, setBranchStatus } from "@/modules/organization/service";

export const updateOrganizationAction = action(organizationSchema, async (i, ctx) => updateOrganization(ctx, i));
export const saveBranchAction = action(branchSchema, async (i, ctx) => saveBranch(ctx, i));
export const setBranchStatusAction = action(branchStatusSchema, async (i, ctx) => setBranchStatus(ctx, i));

/** Carga del logo (FormData: file, branchId opcional). */
export async function uploadLogoAction(fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Seleccione una imagen." };
    await saveLogo(ctx, String(fd.get("branchId") ?? "") || null, file);
    return { ok: true, message: "Logo actualizado." };
  } catch (e) {
    return toActionError(e);
  }
}

export const removeLogoAction = action(logoTargetSchema, async (i, ctx) => removeLogo(ctx, i.branchId));
