/** Reglas puras de planificación de turnos (probadas en tests/unit/schedules.test.ts). */
import { zonedToUtc } from "@/lib/dates";

export interface Interval {
  id?: string;
  start: Date;
  end: Date;
}

/** Convierte fecha + horas locales en instantes UTC. Si fin <= inicio, el turno termina al día siguiente. */
export function shiftInterval(dateStr: string, startTime: string, endTime: string, tz: string): { start: Date; end: Date } {
  const start = zonedToUtc(dateStr, startTime, tz);
  let end = zonedToUtc(dateStr, endTime, tz);
  if (end <= start) {
    const next = new Date(`${dateStr}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    end = zonedToUtc(next.toISOString().slice(0, 10), endTime, tz);
  }
  return { start, end };
}

export function overlaps(a: Interval, b: Interval) {
  return a.start < b.end && b.start < a.end;
}

export function hoursBetween(a: Date, b: Date) {
  return (b.getTime() - a.getTime()) / 3_600_000;
}

export interface ConflictReport {
  errors: string[];
  warnings: string[];
}

/**
 * Evalúa un turno nuevo contra los turnos existentes del empleado.
 *  - Error: traslape con otro turno o con un día de descanso/ausencia aprobada.
 *  - Advertencia: descanso entre turnos menor al mínimo o exceso de horas semanales.
 */
export function evaluateShift(
  candidate: Interval & { breakMinutes?: number },
  existing: (Interval & { breakMinutes?: number })[],
  daysOff: { start: Date; end: Date; label: string }[],
  rules: { minRestHours: number; maxWeeklyHours: number },
): ConflictReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const others = candidate.id ? existing.filter((e) => e.id !== candidate.id) : existing;
  for (const e of others) if (overlaps(candidate, e)) errors.push(`Se traslapa con otro turno (${e.start.toISOString()}).`);
  for (const d of daysOff) if (overlaps(candidate, d)) errors.push(`El empleado tiene ${d.label} aprobado en esa fecha.`);
  for (const e of others) {
    const gap = e.end <= candidate.start ? hoursBetween(e.end, candidate.start) : candidate.end <= e.start ? hoursBetween(candidate.end, e.start) : null;
    if (gap !== null && gap < rules.minRestHours) warnings.push(`Descanso de ${gap.toFixed(1)} h entre turnos (mínimo configurado: ${rules.minRestHours} h).`);
  }
  // Semana ISO (lunes a domingo, UTC) del turno candidato
  const d = new Date(candidate.start);
  const day = (d.getUTCDay() + 6) % 7;
  const weekStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
  const net = (i: Interval & { breakMinutes?: number }) => hoursBetween(i.start, i.end) - (i.breakMinutes ?? 0) / 60;
  const weekly = [...others.filter((e) => e.start >= weekStart && e.start < weekEnd), candidate].reduce((t, i) => t + net(i), 0);
  if (weekly > rules.maxWeeklyHours) warnings.push(`El empleado sumaría ${weekly.toFixed(1)} h en la semana (máximo configurado: ${rules.maxWeeklyHours} h).`);
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}
