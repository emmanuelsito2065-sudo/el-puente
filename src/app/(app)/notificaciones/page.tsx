import Link from "next/link";
import { requireUser } from "@/server/context";
import { db } from "@/server/db";
import { PageHeader, EmptyState, StatusBadge, Pagination, listParams } from "@/components/shared/page";
import { Card, Badge } from "@/components/ui";
import { ActionButton } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { markAllNotificationsRead, markNotificationRead } from "@/app/actions/notifications";
import { formatDateTime } from "@/lib/dates";
import { CHANNELS } from "@/server/services/notifications";

export const metadata = { title: "Notificaciones" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireUser();
  const p = listParams(await searchParams);
  const status = p.get("estado");
  const where = { userId: ctx.user.id, ...(status === "unread" ? { readAt: null } : status === "read" ? { NOT: { readAt: null } } : {}) };
  const [items, total, unread] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.notification.count({ where }),
    db.notification.count({ where: { userId: ctx.user.id, readAt: null } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notificaciones"
        description="Avisos de tareas, aprobaciones, vencimientos y eventos que le corresponden."
        actions={unread > 0 ? <ActionButton action={markAllNotificationsRead} payload={{}} label="Marcar todas como leídas" successMessage="Notificaciones marcadas como leídas." /> : null}
      />
      <Card>
        <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: [{ value: "unread", label: "Sin leer" }, { value: "read", label: "Leídas" }] }]} />
        {items.length === 0 ? (
          <EmptyState title="No hay notificaciones" description="Cuando se le asigne una tarea, se requiera su aprobación o se acerque un vencimiento, aparecerá aquí." />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((n) => (
              <li key={n.id} className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3 ${n.readAt ? "" : "bg-brand-50/40"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-brand" aria-label="Sin leer" />}
                    <p className="text-sm font-medium">{n.link ? <Link href={n.link} className="hover:text-brand">{n.title}</Link> : n.title}</p>
                    <StatusBadge group="NotificationPriority" value={n.priority} />
                  </div>
                  {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.readAt && <ActionButton action={markNotificationRead} payload={{ id: n.id }} label="Marcar como leída" variant="ghost" />}
              </li>
            ))}
          </ul>
        )}
        <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
      </Card>
      <Card className="p-4">
        <p className="text-sm font-semibold">Canales de notificación</p>
        <ul className="mt-2 space-y-1 text-sm">
          <li className="flex flex-wrap items-center gap-2"><Badge tone="positive">Activo</Badge> Notificaciones dentro del sistema</li>
          {CHANNELS.map((c) => (
            <li key={c.channel} className="flex flex-wrap items-center gap-2">
              <Badge tone={c.isConfigured() ? "info" : "warning"}>{c.isConfigured() ? "Credenciales detectadas (proveedor pendiente de implementar)" : "Pendiente de configurar"}</Badge>
              <span className="text-muted">{c.describe()}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
