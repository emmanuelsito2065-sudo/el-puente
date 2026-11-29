/**
 * Envoltura estándar para Server Actions:
 *   1) exige sesión, 2) valida entrada con zod (servidor), 3) ejecuta el caso de uso,
 *   4) traduce errores a mensajes claros sin filtrar detalles internos.
 * La autorización específica (permiso × sucursal) la hace cada servicio con el contexto.
 */
import "server-only";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireActionContext } from "@/server/context";
import type { AuthContext } from "@/server/authz";
import { AppError } from "@/server/errors";
import { logger } from "@/server/logger";

export type ActionResult<T = unknown> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function toActionError(err: unknown): Extract<ActionResult, { ok: false }> {
  if (err instanceof AppError) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
  if (err instanceof z.ZodError) {
    return { ok: false, error: "Revise los campos marcados.", fieldErrors: err.flatten().fieldErrors as Record<string, string[]> };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return { ok: false, error: "Ya existe un registro con esos datos (valor duplicado)." };
    if (err.code === "P2003") return { ok: false, error: "El registro está relacionado con información inexistente o protegida." };
    if (err.code === "P2025") return { ok: false, error: "El registro no existe o fue modificado." };
  }
  if (err instanceof Error && /solo inserción|aprobada|no se puede/i.test(err.message)) {
    // Mensajes de los triggers de integridad de la base de datos
    const m = err.message.match(/(La tabla .*|Transacci[oó]n aprobada.*|No se puede .*|Las partidas .*)/);
    return { ok: false, error: m?.[1]?.split("\n")[0] ?? "Operación bloqueada por reglas de integridad." };
  }
  if (err && typeof err === "object" && "digest" in err && String((err as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) throw err;
  const ref = Math.random().toString(36).slice(2, 10).toUpperCase();
  logger.error("action_failed", { ref, err });
  return { ok: false, error: `Ocurrió un error inesperado. Referencia: ${ref}` };
}

export function action<S extends z.ZodTypeAny, R>(
  schema: S,
  handler: (input: z.infer<S>, ctx: AuthContext) => Promise<R>,
): (raw: z.input<S>) => Promise<ActionResult<R>> {
  return async (raw) => {
    try {
      const ctx = await requireActionContext();
      const input = schema.parse(raw);
      const data = await handler(input, ctx);
      return { ok: true, data };
    } catch (err) {
      return toActionError(err);
    }
  };
}
