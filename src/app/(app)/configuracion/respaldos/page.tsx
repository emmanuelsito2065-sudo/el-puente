import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DataTable, EmptyState, DetailList } from "@/components/shared/page";
import { ConfirmAction } from "@/components/shared/dialogs";
import { Badge } from "@/components/ui";
import { runBackupAction, verifyBackupAction } from "@/app/actions/backups";
import { storage } from "@/server/storage";
import { CHANNELS } from "@/server/services/notifications";
import { getSetting } from "@/server/services/settings";
import { userNameMap } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Respaldos y sistema" };

export default async function BackupsPage() {
  const ctx = await requirePage("backups:view");
  const [records, umap, health, retention, cron, jobs] = await Promise.all([
    db.backupRecord.findMany({ orderBy: { startedAt: "desc" }, take: 50 }), userNameMap(ctx.orgId), storage().healthcheck(),
    getSetting(ctx.orgId, "backups.retentionDays"), getSetting(ctx.orgId, "backups.scheduleCron"),
    db.$queryRawUnsafe<{ name: string; state: string; n: bigint }[]>(`SELECT name, state, count(*)::bigint AS n FROM pgboss.job GROUP BY name, state ORDER BY name`).catch(() => null),
  ]);
  const manage = can(ctx, "backups:manage", null);
  const size = (b: bigint | null) => (b === null ? "—" : Number(b) > 1048576 ? `${(Number(b) / 1048576).toFixed(1)} MB` : `${Math.ceil(Number(b) / 1024)} KB`);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Estrategia de respaldo" description="Respaldo real con pg_dump y archivo comprimido de documentos. La verificación restaura en una base aislada y temporal, nunca sobre producción.">
          <DetailList columns={1} items={[
            { label: "Programación (worker)", value: <code>{cron}</code> }, { label: "Retención local", value: `${retention} días` },
            { label: "Destino", value: process.env.BACKUP_DIR || "./backups" },
            { label: "Copia externa", value: <span className="text-warning">Pendiente: configure la copia del directorio de respaldos a un almacenamiento externo (ver docs/BACKUPS_AND_RECOVERY.md).</span> },
          ]} />
          {manage && <div className="mt-4"><ConfirmAction action={runBackupAction} payload={{}} label="Ejecutar respaldo ahora" variant="primary" size="md" title="Ejecutar respaldo" message="Se generará un respaldo de la base de datos y de los documentos. Puede tardar algunos minutos." /></div>}
        </Section>
        <Section title="Estado del sistema">
          <DetailList columns={1} items={[
            { label: "Almacenamiento de archivos", value: <span>{health.ok ? <Badge tone="positive">Disponible</Badge> : <Badge tone="negative">Error</Badge>} <span className="text-xs text-muted">{health.detail}</span></span> },
            { label: "Procesos en segundo plano", value: jobs ? (jobs.length ? jobs.map((j) => `${j.name}: ${j.state} (${j.n})`).join(" · ") : "Worker sin ejecuciones registradas aún") : <span className="text-warning">El worker aún no se ha iniciado (npm run worker).</span> },
            ...CHANNELS.map((c) => ({ label: c.channel === "EMAIL" ? "Correo electrónico" : "WhatsApp Business", value: c.isConfigured() ? <Badge tone="info">Credenciales detectadas</Badge> : <Badge tone="warning">Pendiente de configurar</Badge> })),
            { label: "Entorno", value: process.env.APP_ENV ?? "development" },
          ]} />
        </Section>
      </div>
      <Section title="Historial de respaldos" flush>
        <DataTable rows={records} empty={<EmptyState title="Aún no hay respaldos" description="Ejecute un respaldo manual o inicie el worker para respaldos programados." />} columns={[
          { key: "d", header: "Inicio", cell: (r) => formatDateTime(r.startedAt) }, { key: "t", header: "Tipo", cell: (r) => (r.type === "DATABASE" ? "Base de datos" : "Documentos") },
          { key: "s", header: "Estado", cell: (r) => <Badge tone={r.status === "SUCCESS" ? "positive" : r.status === "FAILED" ? "negative" : "neutral"}>{r.status === "SUCCESS" ? "Exitoso" : r.status === "FAILED" ? "Fallido" : r.status === "EXPIRED" ? "Expirado (retención)" : "En curso"}</Badge> },
          { key: "z", header: "Tamaño", align: "right", cell: (r) => size(r.sizeBytes) }, { key: "h", header: "SHA-256", cell: (r) => <code className="text-[10px]">{r.sha256?.slice(0, 16) ?? "—"}</code> },
          { key: "v", header: "Verificación", cell: (r) => (r.verifyStatus ? <span title={r.verifyDetail ?? ""}><Badge tone={r.verifyStatus === "VERIFIED" ? "positive" : "negative"}>{r.verifyStatus === "VERIFIED" ? "Verificado" : "Falló"}</Badge> <span className="text-xs text-muted">{formatDateTime(r.verifiedAt)}</span></span> : "—") },
          { key: "u", header: "Origen", cell: (r) => (r.triggeredBy === "SCHEDULE" ? "Programado" : r.triggeredBy ? umap.get(r.triggeredBy) ?? "CLI" : "—") },
          { key: "x", header: "", cell: (r) => (manage && r.type === "DATABASE" && r.status === "SUCCESS" ? <ConfirmAction action={verifyBackupAction} payload={{ id: r.id }} label="Verificar restauración" title="Verificar restauración" message="Se restaurará el respaldo en una base temporal aislada, se compararán conteos y se eliminará la base temporal. No afecta la base en uso." /> : null) },
        ]} />
      </Section>
    </div>
  );
}
