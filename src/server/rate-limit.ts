/**
 * Rate limiting persistente en PostgreSQL (funciona con múltiples instancias, sin Redis).
 * Ventana fija atómica mediante INSERT ... ON CONFLICT.
 */
import { db } from "@/server/db";
import { AppError } from "@/server/errors";

export async function hit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
    VALUES (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" < now() THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" < now() THEN now() + make_interval(secs => ${windowSeconds}) ELSE "RateLimitBucket"."resetAt" END
    RETURNING "count", "resetAt"`;
  const row = rows[0]!;
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), resetAt: row.resetAt };
}

export async function enforce(key: string, limit: number, windowSeconds: number, message = "Demasiados intentos. Espere unos minutos e intente de nuevo.") {
  const r = await hit(key, limit, windowSeconds);
  if (!r.allowed) throw new AppError(message, 429);
}

export async function resetLimit(key: string) {
  await db.rateLimitBucket.delete({ where: { key } }).catch(() => undefined);
}
