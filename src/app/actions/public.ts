"use server";
/**
 * Acciones públicas (sin sesión): solicitud de empleo y cuestionario de candidatos.
 * Protegidas con rate limiting, campo trampa anti-bots, validación estricta y
 * verificación de origen de Server Actions (Next.js).
 */
import { publicApplicationSchema, publicQuestionnaireSchema } from "@/modules/recruitment/schemas";
import { submitPublicApplication, submitQuestionnaire } from "@/modules/recruitment/service";
import { requestMeta } from "@/server/context";
import { toActionError, type ActionResult } from "@/server/action";

export async function submitApplicationAction(fd: FormData): Promise<ActionResult> {
  try {
    const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));
    const input = publicApplicationSchema.parse({ ...raw, privacyAccepted: raw.privacyAccepted === "on" || raw.privacyAccepted === "true" });
    const cv = fd.get("cv");
    const meta = await requestMeta();
    await submitPublicApplication(input, { ip: meta.ip, cv: cv instanceof File && cv.size > 0 ? cv : null });
    return { ok: true, message: "Solicitud enviada." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function submitQuestionnaireAction(raw: { token: string; answers: Record<string, string> }): Promise<ActionResult> {
  try {
    const input = publicQuestionnaireSchema.parse(raw);
    const meta = await requestMeta();
    await submitQuestionnaire(input, meta.ip);
    return { ok: true, message: "Respuestas enviadas." };
  } catch (e) {
    return toActionError(e);
  }
}
