import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { saveMaintenanceAction, progressMaintenanceAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, userOptions, supplierOptions, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { options } from "@/lib/labels";
import { requestFields } from "../fields";

export default async function MaintenanceDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("maintenance:view");
  const { id } = await params;
  const m = await db.maintenanceRequest.findFirst({ where: { id, organizationId: ctx.orgId }, include: { asset: true, supplier: true, logs: { orderBy: { createdAt: "desc" } }, plan: true } });
  if (!m || !can(ctx, "maintenance:view", m.branchId)) notFound();
  const [bopts, bmap, uopts, sopts, umap, assets, tz] = await Promise.all([
    branchOptions(ctx, "maintenance:create"), branchNameMap(ctx.orgId), userOptions(ctx), supplierOptions(ctx.orgId), userNameMap(ctx.orgId),
    db.asset.findMany({ where: { organizationId: ctx.orgId, branchId: m.branchId, archivedAt: null }, select: { id: true, code: true, name: true } }),
    getSetting(ctx.orgId, "general.timezone", m.branchId),
  ]);
  const fields = requestFields({ branches: bopts, assets: assets.map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` })), users: uopts, suppliers: sopts });
  const open = !["COMPLETED", "CANCELLED"].includes(m.status);
  const canEdit = can(ctx, "maintenance:edit", m.branchId) && open;
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/mantenimiento", label: "Mantenimiento" }} title={m.title} description={`${bmap.get(m.branchId)} · ${m.asset ? `${m.asset.code} ${m.asset.name}` : "Instalación general"}`}
        actions={<>
          <StatusBadge group="MaintenanceStatus" value={m.status} />
          {canEdit && <FormDialog wide title="Editar solicitud" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveMaintenanceAction} hidden={{ id: m.id }} fields={fields} defaultValues={formValues(m, fields, {}, tz)} />}
          {canEdit && <FormDialog title="Actualizar avance" triggerLabel="Actualizar avance" action={progressMaintenanceAction} hidden={{ id: m.id }} defaultValues={{ status: m.status === "REPORTED" ? "SCHEDULED" : m.status }}
            fields={[
              { name: "status", label: "Estado", type: "select", required: true, options: options("MaintenanceStatus", ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]) },
              { name: "note", label: "Bitácora", type: "textarea", rows: 2 },
              { name: "result", label: "Resultado (obligatorio al terminar)", type: "textarea", showIf: { field: "status", in: ["COMPLETED"] } },
              { name: "cost", label: "Costo", type: "money", showIf: { field: "status", in: ["COMPLETED", "IN_PROGRESS"] }, help: "Para registrar el gasto en Finanzas, capture un movimiento y adjunte el comprobante." },
              { name: "completedAt", label: "Fecha de ejecución", type: "datetime", showIf: { field: "status", in: ["COMPLETED"] } },
              ...(m.assetId ? [{ name: "assetStatus", label: "Estado del activo al terminar", type: "select" as const, options: options("AssetStatus"), emptyLabel: "Automático", showIf: { field: "status", in: ["COMPLETED", "CANCELLED"] } }] : []),
            ]} />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Detalle"><DetailList items={[
            { label: "Tipo", value: <StatusBadge group="MaintenanceType" value={m.type} /> }, { label: "Prioridad", value: <StatusBadge group="Priority" value={m.priority} /> },
            { label: "Activo", value: m.asset ? <Link className="text-brand hover:underline" href={`/mantenimiento/activos/${m.asset.id}`}>{m.asset.code} · {m.asset.name}</Link> : null },
            { label: "Plan preventivo", value: m.plan?.title }, { label: "Responsable", value: m.assignedUserId ? umap.get(m.assignedUserId) : null },
            { label: "Proveedor de servicio", value: m.supplier ? <Link className="text-brand hover:underline" href={`/proveedores/${m.supplier.id}`}>{m.supplier.name}</Link> : null },
            { label: "Reportó", value: m.reportedById ? umap.get(m.reportedById) : "Sistema" }, { label: "Programado", value: formatDateTime(m.scheduledAt, tz) },
            { label: "Ejecutado", value: formatDateTime(m.completedAt, tz) }, { label: "Costo", value: m.cost ? formatMXN(m.cost) : null },
            { label: "Descripción", value: <span className="prose-content">{m.description}</span>, full: true }, { label: "Resultado", value: <span className="prose-content">{m.result}</span>, full: true },
          ]} /></Section>
          <Section title="Bitácora" flush>
            {m.logs.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin notas.</p> : <ul className="divide-y divide-border">{m.logs.map((l) => <li key={l.id} className="px-5 py-3 text-sm"><p>{l.note}</p><p className="text-xs text-muted">{l.userId ? umap.get(l.userId) : ""} · {formatDateTime(l.createdAt, tz)}</p></li>)}</ul>}
          </Section>
          <LinkedDocuments ctx={ctx} entityType="MaintenanceRequest" entityId={m.id} title="Evidencias y comprobantes" />
        </div>
        <Section title="Historial"><HistoryPanel entityType="MaintenanceRequest" entityId={m.id} orgId={ctx.orgId} tz={tz} /></Section>
      </div>
    </div>
  );
}
