/** Utilidades de fecha. Formato del sistema: DD/MM/AAAA. Zona horaria configurable. */

/** Años que ofrecen los selectores de periodo, presupuestos y cierres. */
export const SYSTEM_YEAR_MIN = 2026;
export const SYSTEM_YEAR_MAX = 2040;
export const SYSTEM_YEARS: number[] = Array.from({ length: SYSTEM_YEAR_MAX - SYSTEM_YEAR_MIN + 1 }, (_, i) => SYSTEM_YEAR_MIN + i);
/** Ajusta un año al rango del sistema. */
export function clampSystemYear(y: number): number {
  if (!Number.isFinite(y)) return SYSTEM_YEAR_MIN;
  return Math.min(SYSTEM_YEAR_MAX, Math.max(SYSTEM_YEAR_MIN, Math.trunc(y)));
}
export const DEFAULT_TZ = "America/Mazatlan";

function parts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour!, min: p.minute! };
}

function toDate(v: Date | string): Date {
  return typeof v === "string" ? new Date(v) : v;
}

/** Columnas @db.Date se guardan a medianoche UTC, por eso se formatean en UTC. */
export function formatDate(v: Date | string | null | undefined): string {
  if (!v) return "—";
  const d = toDate(v);
  if (Number.isNaN(d.getTime())) return "—";
  const p = parts(d, "UTC");
  return `${p.d}/${p.m}/${p.y}`;
}

/** Instantes (DateTime) se muestran en la zona horaria de la organización/sucursal. */
export function formatDateTime(v: Date | string | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!v) return "—";
  const d = toDate(v);
  if (Number.isNaN(d.getTime())) return "—";
  const p = parts(d, tz);
  return `${p.d}/${p.m}/${p.y} ${p.h}:${p.min}`;
}

export function formatTime(v: Date | string | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!v) return "—";
  const p = parts(toDate(v), tz);
  return `${p.h}:${p.min}`;
}

/** "AAAA-MM-DD" (input type=date) -> Date a medianoche UTC (para columnas @db.Date). */
export function parseDateOnly(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("Fecha inválida");
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new Error("Fecha inválida");
  return d;
}

export function toDateInput(v: Date | string | null | undefined): string {
  if (!v) return "";
  return toDate(v).toISOString().slice(0, 10);
}

/** Fecha local "AAAA-MM-DD" de un instante en la zona horaria dada. */
export function localDateString(d: Date, tz: string = DEFAULT_TZ): string {
  const p = parts(d, tz);
  return `${p.y}-${p.m}-${p.d}`;
}

export function localTimeString(d: Date, tz: string = DEFAULT_TZ): string {
  const p = parts(d, tz);
  return `${p.h}:${p.min}`;
}

/** Valor para <input type="datetime-local"> en la zona indicada. */
export function toDateTimeInput(v: Date | string | null | undefined, tz: string = DEFAULT_TZ): string {
  if (!v) return "";
  const d = toDate(v);
  return `${localDateString(d, tz)}T${localTimeString(d, tz)}`;
}

/** Convierte fecha y hora locales (zona tz) en un instante UTC. */
export function zonedToUtc(dateStr: string, timeStr: string, tz: string = DEFAULT_TZ): Date {
  const guess = new Date(`${dateStr}T${timeStr}:00.000Z`);
  if (Number.isNaN(guess.getTime())) throw new Error("Fecha u hora inválida");
  const p = parts(guess, tz);
  const asLocal = Date.UTC(+p.y, +p.m - 1, +p.d, +p.h, +p.min);
  const offset = asLocal - guess.getTime();
  return new Date(guess.getTime() - offset);
}

/** "AAAA-MM-DDTHH:MM" (datetime-local) en zona tz -> instante UTC */
export function parseDateTimeLocal(s: string, tz: string = DEFAULT_TZ): Date {
  const [date, time] = s.split("T");
  if (!date || !time) throw new Error("Fecha y hora inválidas");
  return zonedToUtc(date, time.slice(0, 5), tz);
}

export function monthRange(year: number, month: number): { start: Date; end: Date } {
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month, 1)) };
}

export function yearRange(year: number): { start: Date; end: Date } {
  return { start: new Date(Date.UTC(year, 0, 1)), end: new Date(Date.UTC(year + 1, 0, 1)) };
}

export function periodKey(d: Date): string {
  return d.toISOString().slice(0, 7);
}

export const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const MONTHS_SHORT_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}

export function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
