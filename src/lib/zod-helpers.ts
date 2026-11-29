/**
 * Esquemas reutilizables. Los formularios envían cadenas; el servidor transforma.
 * Se usan tanto en cliente (validación inmediata, modo raw) como en servidor (validación definitiva).
 */
import { z } from "zod";

export const reqStr = (label = "Este campo", max = 200) => z.string().trim().min(1, `${label} es obligatorio.`).max(max, `Máximo ${max} caracteres.`);
export const optStr = (max = 5000) =>
  z.string().trim().max(max, `Máximo ${max} caracteres.`).optional().nullable().transform((v) => (v ? v : null));

export const optId = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
export const reqId = (label = "Seleccione una opción") => z.string().trim().min(1, label);

export const moneyStr = z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Importe inválido (use hasta 2 decimales, sin comas).");
export const optMoney = z
  .string().trim().optional().nullable()
  .refine((v) => !v || /^\d{1,12}(\.\d{1,2})?$/.test(v), "Importe inválido.")
  .transform((v) => (v ? v : null));

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.");
export const optDate = z.string().optional().nullable()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Fecha inválida.")
  .transform((v) => (v ? v : null));
export const dateTimeStr = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Fecha y hora inválidas.");
export const optDateTime = z.string().optional().nullable()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v), "Fecha y hora inválidas.")
  .transform((v) => (v ? v : null));
export const timeStr = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:MM).");

export const intStr = (min = 0, max = 1_000_000) =>
  z.union([z.string(), z.number()]).transform((v) => Number(v)).pipe(z.number().int("Debe ser un número entero.").min(min, `Mínimo ${min}.`).max(max, `Máximo ${max}.`));
export const decStr = z.string().trim().regex(/^-?\d{1,12}(\.\d{1,4})?$/, "Número inválido.");

export const boolish = z.union([z.boolean(), z.string()]).transform((v) => v === true || v === "true" || v === "on");

export const emailOpt = z.string().trim().optional().nullable()
  .refine((v) => !v || z.string().email().safeParse(v).success, "Correo inválido.")
  .transform((v) => (v ? v.toLowerCase() : null));
export const phoneOpt = z.string().trim().optional().nullable()
  .refine((v) => !v || /^[+\d][\d\s()-]{6,20}$/.test(v), "Teléfono inválido.")
  .transform((v) => (v ? v : null));

/** RFC mexicano (persona física 13 o moral 12 caracteres) */
export const rfcOpt = z.string().trim().toUpperCase().optional().nullable()
  .refine((v) => !v || /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(v), "RFC inválido.")
  .transform((v) => (v ? v : null));
export const curpOpt = z.string().trim().toUpperCase().optional().nullable()
  .refine((v) => !v || /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/.test(v), "CURP inválida.")
  .transform((v) => (v ? v : null));
export const nssOpt = z.string().trim().optional().nullable()
  .refine((v) => !v || /^\d{11}$/.test(v), "NSS inválido (11 dígitos).")
  .transform((v) => (v ? v : null));

export const idSchema = z.object({ id: z.string().min(1) });
