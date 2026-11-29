"use server";
import { action } from "@/server/action";
import { identitySchema, identityStatusSchema } from "@/modules/identity/schemas";
import { saveIdentity, setIdentityStatus } from "@/modules/identity/service";

export const saveIdentityAction = action(identitySchema, async (i, ctx) => saveIdentity(ctx, i));
export const setIdentityStatusAction = action(identityStatusSchema, async (i, ctx) => setIdentityStatus(ctx, i));
