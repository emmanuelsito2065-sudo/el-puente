/**
 * Sesiones en base de datos con token opaco.
 *  - El token (32 bytes aleatorios) solo vive en una cookie HttpOnly/Secure/SameSite=Lax.
 *  - En BD se guarda SHA-256(token) como id: una fuga de la tabla no permite secuestrar sesiones.
 *  - Expiración absoluta de 7 días con renovación deslizante; inactividad > 12 h invalida.
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/server/db";

export const SESSION_COOKIE = "ep_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null }) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: { id: hashToken(token), userId, expiresAt, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 300) ?? null },
  });
  return { token, expiresAt };
}

export async function validateSessionToken(token: string) {
  const id = hashToken(token);
  const session = await db.session.findUnique({ where: { id }, include: { user: true } });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || now - session.lastSeenAt.getTime() > SESSION_IDLE_MS || session.user.status !== "ACTIVE") {
    await db.session.delete({ where: { id } }).catch(() => undefined);
    return null;
  }
  // Renovación deslizante (como máximo una escritura cada 5 minutos)
  if (now - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    await db.session.update({ where: { id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  return session;
}

export async function invalidateSession(token: string) {
  await db.session.delete({ where: { id: hashToken(token) } }).catch(() => undefined);
}

export async function invalidateUserSessions(userId: string, exceptTokenHash?: string) {
  await db.session.deleteMany({ where: { userId, ...(exceptTokenHash ? { NOT: { id: exceptTokenHash } } : {}) } });
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}
