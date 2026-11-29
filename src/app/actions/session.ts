"use server";
import { cookies } from "next/headers";
import { loginSchema, changePasswordSchema, branchSelectSchema } from "@/modules/account/schemas";
import { redirect } from "next/navigation";
import { login, changePassword } from "@/server/services/auth";
import { SESSION_COOKIE, invalidateSession, sessionCookieOptions } from "@/server/auth/session";
import { BRANCH_COOKIE, requestMeta } from "@/server/context";
import { action, toActionError, type ActionResult } from "@/server/action";
import { accessibleBranches, hasOrgScope } from "@/server/authz";
import { AppError } from "@/server/errors";


export async function loginAction(raw: { email: string; password: string }): Promise<ActionResult<{ mustChangePassword: boolean }>> {
  try {
    const input = loginSchema.parse(raw);
    const meta = await requestMeta();
    const s = await login({ ...input, ip: meta.ip, userAgent: meta.userAgent });
    (await cookies()).set(SESSION_COOKIE, s.token, sessionCookieOptions(s.expiresAt));
    return { ok: true, data: { mustChangePassword: s.mustChangePassword } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function logoutAction(): Promise<ActionResult> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await invalidateSession(token);
  jar.delete(SESSION_COOKIE);
  jar.delete(BRANCH_COOKIE);
  return { ok: true };
}

export async function logoutAndRedirect() {
  await logoutAction();
  redirect("/login");
}

export const setActiveBranch = action(branchSelectSchema, async ({ branchId }, ctx) => {
  const jar = await cookies();
  if (branchId === "all") {
    if (!hasOrgScope(ctx)) throw new AppError("Su usuario solo tiene acceso a sucursales específicas.");
    jar.set(BRANCH_COOKIE, "all", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
    return;
  }
  const allowed = await accessibleBranches(ctx);
  if (!allowed.some((b) => b.id === branchId)) throw new AppError("No tiene acceso a esa sucursal.");
  jar.set(BRANCH_COOKIE, branchId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
});

export const changePasswordAction = action(
  changePasswordSchema,
  async (input, ctx) => {
    await changePassword(ctx, input);
  },
);
