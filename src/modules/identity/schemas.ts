import { z } from "zod";
import { reqStr, optStr } from "@/lib/zod-helpers";

export const IDENTITY_TYPES = [
  "HISTORY", "BACKGROUND", "PURPOSE", "MISSION", "VISION", "VALUES", "PHILOSOPHY", "CULTURE", "DNA", "MANIFESTO", "CODE_OF_CONDUCT",
  "GENERAL_POLICIES", "SERVICE_PRINCIPLES", "CORPORATE_OBJECTIVES", "VISUAL_IDENTITY", "LOGO", "COLORS", "TYPOGRAPHY", "BRAND_MANUAL",
] as const;

export const identitySchema = z.object({
  id: z.string().optional(),
  type: z.enum(IDENTITY_TYPES),
  title: reqStr("El título", 200),
  content: z.string().trim().min(1, "El contenido es obligatorio.").max(50000),
  branchId: z.string().min(1, "Seleccione el ámbito."),
  changeNote: optStr(500),
});

export const identityStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["PUBLISHED", "ARCHIVED", "DRAFT"]), reason: z.string().optional() });
