import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { progressIncidentAction } from "@/app/actions/operations";
import { branchNameMap, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";
import { label, options } from "@/lib/labels";

export default async function IncidentDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("quality:view");
  const { id } = await params;
  const i = await db.incident.findFirst({ where: { id, organizationId: ctx.orgId }, include: { checklistRun: { include: { template: true } } } });
  if (!i || !can(ctx, "quality:view", i.branchId)) notFound();
  const [bmap, umap, tz] = await Promise.all([branchNameMap(ctx.orgId), userNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", i.branchId)]);
  const canClose = can(ctx, "quality:approve", i.branchId);
  const statusOpts = options("IncidentStatus").filter((o) => o.value !== "CLOSED" || canClose);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/calidad", label: "Incidencias" }} title={i.title} description={`${label("IncidentType", i.type)} · ${bmap.get(i.branchId)} · ${formatDateTime(i.occurredAt, tz)}`}
        actions={<>
          <StatusBadge group="Severity" value={i.severity} /><StatusBadge group="IncidentStatus" value={i.status} />
          {i.status !== "CLOSED" && can(ctx, "quality:edit", i.branchId) && <FormDialog title="Dar seguimiento" triggerLabel="Seguimiento" action={progressIncidentAction} hidden={{ id: i.id }} columns={1} defaultValues={{ status: i.status, correctiveAction: i.correctiveAction ?? "" }}
            fields={[{ name: "status", label: "Estado", type: "select", options: statusOpts, required: true }, { name: "correctiveAction", label: "Acción correctiva", type: "textarea" }, { name: "closingNotes", label: "Notas de cierre (obligatorias para cerrar)", type: "textarea", showIf: { field: "status", in: ["CLOSED"] } }]} />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Detalle"><DetailList items={[
            { label: "Reportó", value: i.reportedById ? umap.get(i.reportedById) : null }, { label: "Responsable", value: i.assignedUserId ? umap.get(i.assignedUserId) : null },
            { label: "Origen", value: i.checklistRun ? <Link className="text-brand hover:underline" href={`/calidad/revisiones/${i.checklistRun.id}`}>Revisión «{i.checklistRun.template.name}»</Link> : "Registro directo" },
            { label: "Cerrada", value: i.closedAt ? `${formatDateTime(i.closedAt, tz)} por ${i.closedById ? umap.get(i.closedById) : ""}` : null },
            { label: "Descripción", value: <span className="prose-content">{i.description}</span>, full: true },
            { label: "Acción correctiva", value: <span className="prose-content">{i.correctiveAction}</span>, full: true },
            { label: "Notas de cierre", value: <span className="prose-content">{i.closingNotes}</span>, full: true },
          ]} /></Section>
          <LinkedDocuments ctx={ctx} entityType="Incident" entityId={i.id} title="Fotografías y evidencias" />
        </div>
        <Section title="Historial"><HistoryPanel entityType="Incident" entityId={i.id} orgId={ctx.orgId} tz={tz} /></Section>
      </div>
    </div>
  );
}
