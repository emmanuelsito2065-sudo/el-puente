"use server";
import { action } from "@/server/action";
import { idOnly } from "@/modules/common-schemas";
import { createUserSchema, assignRoleSchema, removeRoleSchema, userStatusSchema, roleSchema, linkEmployeeSchema } from "@/modules/users/schemas";
import { createUser, assignRole, removeRole, setUserStatus, resetUserPassword, saveRole, linkEmployee } from "@/modules/users/service";

export const createUserAction = action(createUserSchema, async (i, ctx) => createUser(ctx, i));
export const assignRoleAction = action(assignRoleSchema, async (i, ctx) => assignRole(ctx, i));
export const removeRoleAction = action(removeRoleSchema, async (i, ctx) => removeRole(ctx, i.id));
export const setUserStatusAction = action(userStatusSchema, async (i, ctx) => setUserStatus(ctx, i));
export const resetPasswordAction = action(idOnly, async (i, ctx) => resetUserPassword(ctx, i.id));
export const saveRoleAction = action(roleSchema, async (i, ctx) => saveRole(ctx, i));
export const linkEmployeeAction = action(linkEmployeeSchema, async (i, ctx) => linkEmployee(ctx, i));
