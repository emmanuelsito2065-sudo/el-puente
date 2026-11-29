"use server";
import { action } from "@/server/action";
import { organizationSchema, branchSchema, branchStatusSchema } from "@/modules/organization/schemas";
import { updateOrganization, saveBranch, setBranchStatus } from "@/modules/organization/service";

export const updateOrganizationAction = action(organizationSchema, async (i, ctx) => updateOrganization(ctx, i));
export const saveBranchAction = action(branchSchema, async (i, ctx) => saveBranch(ctx, i));
export const setBranchStatusAction = action(branchStatusSchema, async (i, ctx) => setBranchStatus(ctx, i));
