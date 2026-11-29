import type { FieldDef } from "@/components/shared/entity-form";
import { toDateInput, toDateTimeInput } from "@/lib/dates";

/**
 * Extrae del registro SOLO los campos del formulario y los serializa a texto
 * (fechas, decimales, nulos). Evita enviar al cliente datos no necesarios.
 */
export function formValues(record: Record<string, unknown>, fields: FieldDef[], extra: Record<string, unknown> = {}, tz?: string) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = record[f.name];
    if (v === null || v === undefined) out[f.name] = f.type === "checkbox" ? false : f.type === "multicheck" ? [] : "";
    else if (f.type === "date") out[f.name] = toDateInput(v as Date);
    else if (f.type === "datetime") out[f.name] = toDateTimeInput(v as Date, tz);
    else if (f.type === "money") out[f.name] = typeof v === "object" && "toFixed" in (v as object) ? (v as { toFixed(n: number): string }).toFixed(2) : String(v);
    else if (f.type === "checkbox" || f.type === "multicheck") out[f.name] = v;
    else if (v instanceof Date) out[f.name] = toDateInput(v);
    else if (typeof v === "object") out[f.name] = String(v);
    else out[f.name] = typeof v === "number" ? String(v) : v;
  }
  return { ...out, ...extra };
}
