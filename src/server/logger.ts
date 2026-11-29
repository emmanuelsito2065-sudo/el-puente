/**
 * Registro estructurado (JSON por línea) hacia stdout/stderr, listo para ser recolectado
 * por la plataforma de despliegue (journald, CloudWatch, Loki, Datadog, etc.).
 * Nunca registrar contraseñas, tokens ni datos personales sensibles.
 */
type Level = "debug" | "info" | "warn" | "error";

const REDACT = /pass(word)?|token|secret|authorization|cookie|hash|curp|rfc|nss/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack };
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, REDACT.test(k) ? "[REDACTED]" : redact(v, depth + 1)]));
}

function write(level: Level, msg: string, meta?: Record<string, unknown>) {
  if (process.env.APP_ENV === "test" && level === "debug") return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...((redact(meta) as object) ?? {}) });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => write("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => write("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => write("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => write("error", msg, meta),
};
