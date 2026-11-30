import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { saveAssetAction, saveMaintenancePlanAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, employeeOptions } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, sum } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { label } from "@/lib/labels";
import { fullName } from "@/lib/utils";
import { assetFields } from "../../fields";

export default async function AssetDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("maintenance:view");
  const { id } = await params;
  const a = await db.asset.findFirst({ where: { id, organizationId: ctx.orgId }, include: { responsible: true, maintenance: { orderBy: { createdAt: "desc" } }, plans: true } });
  if (!a || !can(ctx, "maintenance:view", a.branchId)) notFound();
  const [bopts, bmap, eopts] = await Promise.all([branchOptions(ctx, "maintenance:create"), branchNameMap(ctx.orgId), employeeOptions(ctx)]);
  const fields = assetFields({ branches: bopts, employees: eopts });
  const canEdit = can(ctx, "maintenance:edit", a.branchId);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/mantenimiento/activos", label: "Activos" }} title={`${a.code} · ${a.name}`} description={`${label("AssetCategory", a.category)} · ${bmap.get(a.branchId)}${a.location ? ` · ${a.location}` : ""}`}
        actions={<>
          <StatusBadge group="AssetStatus" value={a.status} />
          {canEdit && <FormDialog wide title="Editar activo" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveAssetAction} hidden={{ id: a.id }} fields={fields} defaultValues={formValues(a, fields)} />}
          {can(ctx, "maintenance:create", a.branchId) && <FormDialog title="Plan de mantenimiento preventivo" triggerLabel="Plan preventivo" action={saveMaintenancePlanAction} hidden={{ assetId: a.id }} columns={1} defaultValues={{ frequencyDays: "90", nextDueAt: new Date().toISOString().slice(0, 10) }}
            fields={[{ name: "title", label: "Actividad", required: true, placeholder: "P. ej. Limpieza de condensador" }, { name: "frequencyDays", label: "Frecuencia (días)", type: "number", min: 1, required: true }, { name: "nextDueAt", label: "Próxima fecha", type: "date", required: true }]} />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Ficha del activo"><DetailList items={[
            { label: "Marca", value: a.brand }, { label: "Modelo", value: a.model }, { label: "Serie", value: a.serialNumber }, { label: "Adquisición", value: formatDate(a.acquiredAt) },
            { label: "Costo", value: a.acquisitionCost ? formatMXN(a.acquisitionCost) : null }, { label: "Responsable", value: a.responsible ? fullName(a.responsible) : null },
            { label: "Garantía", value: a.warrantyUntil ? `Hasta ${formatDate(a.warrantyUntil)}${a.warrantyNotes ? ` · ${a.warrantyNotes}` : ""}` : null },
            { label: "Costo acumulado de mantenimiento", value: formatMXN(sum(a.maintenance.map((m) => m.cost ?? 0))) },
            { label: "Descripción", value: a.description, full: true },
          ]} /></Section>
          <Section title="Historial de mantenimiento" flush>
            <DataTable rows={a.maintenance} rowHref={(m) => `/mantenimiento/${m.id}`} empty={<p className="px-5 py-4 text-sm text-muted">Sin mantenimientos.</p>} columns={[
              { key: "t", header: "Solicitud", cell: (m) => m.title }, { key: "ty", header: "Tipo", cell: (m) => <StatusBadge group="MaintenanceType" value={m.type} /> },
              { key: "d", header: "Fecha", cell: (m) => formatDate(m.completedAt ?? m.createdAt) }, { key: "c", header: "Costo", align: "right", cell: (m) => (m.cost ? formatMXN(m.cost) : "—") },
              { key: "s", header: "Estado", cell: (m) => <StatusBadge group="MaintenanceStatus" value={m.status} /> },
            ]} />
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Asset" entityId={a.id} title="Documentación (facturas, garantías, manuales)" />
        </div>
        <div className="space-y-6">
          <Section title="Planes preventivos">
            {a.plans.length === 0 ? <p className="text-sm text-muted">Sin planes.</p> : <ul className="space-y-2 text-sm">{a.plans.map((p) => <li key={p.id}><p className="font-medium">{p.title}</p><p className="text-xs text-muted">Cada {p.frequencyDays} días · próxima {formatDate(p.nextDueAt)}{p.isActive ? "" : " · inactivo"}</p></li>)}</ul>}
            <p className="mt-3 text-xs text-muted">El proceso en segundo plano crea la solicitud preventiva cuando vence el plan. <Link href="/mantenimiento" className="text-brand hover:underline">Ver solicitudes</Link></p>
          </Section>
          <Section title="Historial"><HistoryPanel entityType="Asset" entityId={a.id} orgId={ctx.orgId} /></Section>
        </div>
      </div>
    </div>
  );
}
