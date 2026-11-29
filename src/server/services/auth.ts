/**
 * Casos de uso de autenticación (independientes de Next para poder probarlos).
 * - Rate limiting por IP y por cuenta.
 * - Bloqueo temporal tras 5 intentos fallidos (15 min).
 * - Mensaje genérico que no revela si el correo existe.
 */
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { hashPassword, verifyPassword, passwordPolicyErrors } from "@/server/auth/password";
import { createSession, invalidateUserSessions } from "@/server/auth/session";
import { enforce } from "@/server/rate-limit";
import { AppError } from "@/server/errors";
import type { AuthContext } from "@/server/authz";

const GENERIC = "Correo o contraseña incorrectos.";
// Hash ficticio para igualar el tiempo de respuesta cuando el usuario no existe
let dummyHash: string | null = null;

export async function login(input: { email: string; password: string; ip: string | null; userAgent: string | null }) {
  const email = input.email.trim().toLowerCase();
  await enforce(`login:ip:${input.ip ?? "unknown"}`, 20, 15 * 60);
  await enforce(`login:email:${email}`, 10, 15 * 60);

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    dummyHash ??= await hashPassword("dummy-password-for-timing");
    await verifyPassword(dummyHash, input.password);
    await audit(null, { action: "LOGIN_FAILED", entityType: "User", context: `correo no registrado; ip=${input.ip}` });
    throw new AppError(GENERIC, 401);
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError("La cuenta está bloqueada temporalmente por intentos fallidos. Intente más tarde.", 423);
  }
  if (user.status !== "ACTIVE") {
    await audit(null, { action: "LOGIN_BLOCKED", entityType: "User", entityId: user.id, context: "usuario suspendido" });
    throw new AppError(GENERIC, 401);
  }
  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) {
    const failed = user.failedLoginCount + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedLoginCount: failed >= 5 ? 0 : failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null },
    });
    await audit(null, { action: failed >= 5 ? "ACCOUNT_LOCKED" : "LOGIN_FAILED", entityType: "User", entityId: user.id, context: `ip=${input.ip}` });
    throw new AppError(GENERIC, 401);
  }
  await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } });
  const session = await createSession(user.id, { ip: input.ip, userAgent: input.userAgent });
  await db.auditLog.create({
    data: { organizationId: user.organizationId, userId: user.id, userName: user.name, action: "LOGIN", entityType: "User", entityId: user.id, ip: input.ip, userAgent: input.userAgent?.slice(0, 300) },
  });
  return { ...session, mustChangePassword: user.mustChangePassword };
}

export async function changePassword(ctx: AuthContext, input: { current: string; next: string }) {
  const user = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  await enforce(`pwchange:${user.id}`, 5, 15 * 60);
  if (!(await verifyPassword(user.passwordHash, input.current))) throw new AppError("La contraseña actual no es correcta.", 400, { current: ["Incorrecta"] });
  const errors = passwordPolicyErrors(input.next);
  if (errors.length) throw new AppError("La nueva contraseña no cumple la política.", 400, { next: errors });
  if (input.current === input.next) throw new AppError("La nueva contraseña debe ser distinta.", 400, { next: ["Debe ser distinta a la actual"] });
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.next), mustChangePassword: false } });
  await invalidateUserSessions(user.id, ctx.sessionId);
  await audit(ctx, { action: "PASSWORD_CHANGED", entityType: "User", entityId: user.id });
}
