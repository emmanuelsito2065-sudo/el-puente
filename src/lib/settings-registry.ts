/**
 * Registro de parámetros configurables. Cada parámetro define:
 *  - valor por defecto del sistema,
 *  - si la sucursal puede sobrescribirlo (overridable),
 *  - un validador zod.
 * Resolución: excepción de sucursal > valor corporativo > valor por defecto.
 * Ver docs/BRANCHES.md.
 */
import { z } from "zod";

export interface SettingDef<T> {
  key: string;
  label: string;
  description: string;
  group: string;
  overridable: boolean;
  schema: z.ZodType<T>;
  defaultValue: T;
  input: "text" | "number" | "money" | "boolean" | "time" | "textarea" | "select";
  options?: { value: string; label: string }[];
}

function def<T>(d: SettingDef<T>): SettingDef<T> {
  return d;
}

export const SETTINGS = [
  def({
    key: "general.timezone", label: "Zona horaria", group: "General", input: "select", overridable: true,
    description: "Zona horaria para fechas, horarios y recordatorios.",
    schema: z.string().min(3), defaultValue: "America/Mazatlan",
    options: ["America/Mazatlan", "America/Mexico_City", "America/Tijuana", "America/Hermosillo", "America/Chihuahua", "America/Monterrey", "America/Cancun"].map((v) => ({ value: v, label: v })),
  }),
  def({
    key: "general.adminHours", label: "Horario administrativo", group: "General", input: "text", overridable: true,
    description: "Horario de atención administrativa (texto libre).", schema: z.string().max(200), defaultValue: "",
  }),
  def({
    key: "finance.approvalThreshold", label: "Monto que requiere aprobación", group: "Finanzas", input: "money", overridable: true,
    description: "Movimientos con total mayor o igual a este monto quedan pendientes de aprobación por un usuario distinto al que los registró. 0 = todos requieren aprobación.",
    schema: z.string().regex(/^\d+(\.\d{1,2})?$/), defaultValue: "5000.00",
  }),
  def({
    key: "finance.defaultTaxConfigurationName", label: "Tratamiento de IVA sugerido", group: "Finanzas", input: "text", overridable: true,
    description: "Nombre de la configuración fiscal sugerida al capturar movimientos (p. ej. «IVA 16%» o «IVA 8% región fronteriza»).",
    schema: z.string().max(80), defaultValue: "IVA 16%",
  }),
  def({
    key: "finance.requireInvoiceForCreditableTax", label: "Exigir comprobante para IVA acreditable", group: "Finanzas", input: "boolean", overridable: false,
    description: "Si está activo, solo se marca IVA acreditable cuando el movimiento tiene comprobante fiscal (UUID CFDI).",
    schema: z.boolean(), defaultValue: true,
  }),
  def({
    key: "schedules.maxWeeklyHours", label: "Horas máximas semanales por empleado", group: "Horarios", input: "number", overridable: true,
    description: "Se usa para advertir conflictos de planificación. Referencia: jornada máxima de la LFT; ajuste según su política.",
    schema: z.number().int().min(1).max(168), defaultValue: 48,
  }),
  def({
    key: "schedules.minRestHours", label: "Descanso mínimo entre turnos (horas)", group: "Horarios", input: "number", overridable: true,
    description: "Advierte cuando un empleado tiene menos horas de descanso entre dos turnos.", schema: z.number().int().min(0).max(48), defaultValue: 10,
  }),
  def({
    key: "recruitment.privacyNotice", label: "Aviso de privacidad para candidatos", group: "Reclutamiento", input: "textarea", overridable: false,
    description: "Texto del aviso de privacidad que se muestra y debe aceptarse en el formulario público de empleo. Debe ser revisado por el responsable legal.",
    schema: z.string().max(20000), defaultValue: "",
  }),
  def({
    key: "recruitment.privacyNoticeVersion", label: "Versión del aviso de privacidad", group: "Reclutamiento", input: "text", overridable: false,
    description: "Identificador de versión que se guarda con cada consentimiento.", schema: z.string().max(40), defaultValue: "1.0",
  }),
  def({
    key: "notifications.taskDueSoonHours", label: "Aviso de vencimiento de tareas (horas antes)", group: "Notificaciones", input: "number", overridable: true,
    description: "Horas de anticipación para notificar tareas próximas a vencer.", schema: z.number().int().min(1).max(720), defaultValue: 24,
  }),
  def({
    key: "notifications.obligationDueSoonDays", label: "Aviso de vencimiento de cuentas (días antes)", group: "Notificaciones", input: "number", overridable: true,
    description: "Días de anticipación para alertar cuentas por pagar/cobrar próximas a vencer.", schema: z.number().int().min(1).max(90), defaultValue: 5,
  }),
  def({
    key: "maintenance.warrantyAlertDays", label: "Aviso de vencimiento de garantías (días)", group: "Mantenimiento", input: "number", overridable: true,
    description: "Días de anticipación para alertar garantías de activos por vencer.", schema: z.number().int().min(1).max(365), defaultValue: 30,
  }),
  def({
    key: "documents.maxUploadMb", label: "Tamaño máximo de archivo (MB)", group: "Documentación", input: "number", overridable: false,
    description: "Límite de tamaño por archivo cargado.", schema: z.number().int().min(1).max(50), defaultValue: 10,
  }),
  def({
    key: "backups.retentionDays", label: "Retención de respaldos (días)", group: "Respaldos", input: "number", overridable: false,
    description: "Los respaldos más antiguos se eliminan del destino local tras este periodo.", schema: z.number().int().min(1).max(3650), defaultValue: 30,
  }),
  def({
    key: "backups.scheduleCron", label: "Programación de respaldos (cron)", group: "Respaldos", input: "text", overridable: false,
    description: "Expresión cron (zona del servidor) para respaldos automáticos ejecutados por el worker.", schema: z.string().max(60), defaultValue: "0 3 * * *",
  }),
] as const;

export type SettingKey = (typeof SETTINGS)[number]["key"];
type SettingByKey<K extends SettingKey> = Extract<(typeof SETTINGS)[number], { key: K }>;
export type SettingValue<K extends SettingKey> = SettingByKey<K>["defaultValue"];

export const SETTINGS_BY_KEY: Record<string, SettingDef<unknown>> = Object.fromEntries(
  SETTINGS.map((s) => [s.key, s as unknown as SettingDef<unknown>]),
);

// ---------------------------------------------------------------------------
// Resolución de herencia (función pura, probada en tests/unit/settings.test.ts)
// ---------------------------------------------------------------------------

export type SettingSource = "DEFAULT" | "CORPORATE" | "BRANCH_OVERRIDE";

export interface StoredSetting {
  key: string;
  branchId: string | null;
  value: unknown;
}

export interface ResolvedSetting {
  key: string;
  value: unknown;
  source: SettingSource;
  corporateValue: unknown;
  overridable: boolean;
}

export function resolveSetting(key: string, stored: StoredSetting[], branchId: string | null): ResolvedSetting {
  const d = SETTINGS_BY_KEY[key];
  if (!d) throw new Error(`Parámetro desconocido: ${key}`);
  const corporate = stored.find((s) => s.key === key && s.branchId === null);
  const corporateValue = corporate ? corporate.value : d.defaultValue;
  if (branchId && d.overridable) {
    const override = stored.find((s) => s.key === key && s.branchId === branchId);
    if (override) return { key, value: override.value, source: "BRANCH_OVERRIDE", corporateValue, overridable: true };
  }
  return { key, value: corporateValue, source: corporate ? "CORPORATE" : "DEFAULT", corporateValue, overridable: d.overridable };
}

// ---------------------------------------------------------------------------
// Herencia de registros (procedimientos, identidad): base corporativa + excepciones
// ---------------------------------------------------------------------------

export interface InheritableRecord {
  id: string;
  branchId: string | null;
  baseId?: string | null; // id del registro corporativo que esta excepción reemplaza
}

export type EffectiveRecord<T> = T & { inheritance: "CORPORATE" | "BRANCH_OVERRIDE" | "BRANCH_ONLY" };

/**
 * Devuelve el conjunto efectivo para una sucursal:
 *  - registros corporativos sin excepción en la sucursal  -> CORPORATE (heredado)
 *  - excepciones de la sucursal sobre un corporativo      -> BRANCH_OVERRIDE
 *  - registros propios de la sucursal sin base             -> BRANCH_ONLY
 */
export function effectiveRecords<T extends InheritableRecord>(records: T[], branchId: string): EffectiveRecord<T>[] {
  const overrides = records.filter((r) => r.branchId === branchId && r.baseId);
  const overridden = new Set(overrides.map((r) => r.baseId));
  const out: EffectiveRecord<T>[] = [];
  for (const r of records) {
    if (r.branchId === null && !overridden.has(r.id)) out.push({ ...r, inheritance: "CORPORATE" });
    else if (r.branchId === branchId) out.push({ ...r, inheritance: r.baseId ? "BRANCH_OVERRIDE" : "BRANCH_ONLY" });
  }
  return out;
}
