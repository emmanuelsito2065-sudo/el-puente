import { z } from "zod";
export const idOnly = z.object({ id: z.string().min(1) });
export const empty = z.object({}).passthrough();
export const idWithReason = z.object({ id: z.string().min(1), reason: z.string().trim().max(1000).optional() });
export const idWithRequiredReason = z.object({ id: z.string().min(1), reason: z.string().trim().min(3, "Indique el motivo.").max(1000) });
