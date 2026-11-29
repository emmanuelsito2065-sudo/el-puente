import { db } from "@/server/db";
import { formatDateTime } from "@/lib/dates";
import { EmptyState } from "@/components/shared/page";

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Creó el registro", UPDATE: "Modificó", ARCHIVE: "Archivó", RESTORE: "Restauró", APPROVE: "Aprobó", REJECT: "Rechazó",
  REVERSE: "Registró reverso", PUBLISH: "Publicó", STATUS: "Cambió el estado", UPLOAD: "Cargó documento", NEW_VERSION: "Nueva versión",
  DOWNLOAD: "Descargó documento", HIRE: "Registró contratación", CLOSE: "Cerró", REOPEN: "Reabrió", PAY: "Registró pago", ASSIGN: "Asignó",
  COMMENT: "Comentó", SUBMIT: "Envió", CONVERT: "Convirtió", OVERRIDE: "Creó excepción de sucursal", DELETE: "Eliminó",
};

function summarize(after: unknown): string | null {
  if (!after || typeof after !== "object") return null;
  const entries = Object.entries(after as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && typeof v !== "object").slice(0, 6);
  if (!entries.length) return null;
  return entries.map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(" · ");
}

/** Historial de un registro a partir de la bitácora de auditoría (solo inserción). */
export async function HistoryPanel({ entityType, entityId, orgId, tz }: { entityType: string | string[]; entityId: string; orgId: string; tz?: string }) {
  const logs = await db.auditLog.findMany({
    where: { organizationId: orgId, entityType: { in: Array.isArray(entityType) ? entityType : [entityType] }, entityId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  if (!logs.length) return <EmptyState title="Sin movimientos registrados" description="Las operaciones sobre este registro aparecerán aquí." />;
  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {logs.map((l) => (
        <li key={l.id} className="relative">
          <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand" />
          <p className="text-sm">
            <span className="font-medium">{l.userName ?? "Sistema"}</span> · {ACTION_LABELS[l.action] ?? l.action}
          </p>
          <p className="text-xs text-muted">{formatDateTime(l.createdAt, tz)}{l.context ? ` · ${l.context}` : ""}</p>
          {summarize(l.after) && <p className="mt-1 break-words text-xs text-muted">{summarize(l.after)}</p>}
        </li>
      ))}
    </ol>
  );
}
