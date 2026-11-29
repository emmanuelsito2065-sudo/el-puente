import { z } from "zod";
import { SETTINGS_BY_KEY } from "@/lib/settings-registry";

/** El formulario envía texto; se convierte al tipo del parámetro antes de validar con su esquema. */
export const settingFormSchema = z
  .object({
    key: z.string().min(1),
    value: z.union([z.string(), z.boolean(), z.number()]),
    branchId: z.string().optional().nullable(),
    reason: z.string().trim().max(500).optional().nullable(),
  })
  .transform((d) => {
    const def = SETTINGS_BY_KEY[d.key];
    let value: unknown = d.value;
    if (def?.input === "number") value = Number(d.value);
    if (def?.input === "boolean") value = d.value === true || d.value === "true";
    if (typeof value === "string") value = value.trim();
    return { key: d.key, value, branchId: d.branchId || null, reason: d.reason || undefined };
  });

export const settingResetSchema = z.object({ key: z.string().min(1), branchId: z.string().min(1), reason: z.string().optional() });
