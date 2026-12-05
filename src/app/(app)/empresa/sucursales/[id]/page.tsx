import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatCard, StatusBadge, DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { saveBranchAction, setBranchStatusAction, uploadLogoAction, removeLogoAction } from "@/app/actions/organization";
import { LogoUpload } from "@/components/shared/logo-upload";
import { resolveLogo, logoUrl } from "@/modules/organization/logo";
import { branchIndicators, branchReadiness } from "@/modules/organization/service";
import { employeeOptions } from "@/server/services/lookups";
import { listResolvedSettings } from "@/server/services/settings";
import { SETTINGS_BY_KEY } from "@/lib/settings-registry";
import { formatDate } from "@/lib/dates";
import type { FieldDef } from "@/components/shared/entity-form";
import { formValues } from "@/lib/form-values";
import { fullName } from "@/lib/utils";
import { label } from "@/lib/labels";
import { Badge } from "@/components/ui";

export default async function BranchPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("organization:view");
  const { id } = await params;
  const b = await db.branch.findFirst({ where: { id, organizationId: ctx.orgId }, include: { manager: true } });
  if (!b || !can(ctx, "organization:view", b.id)) notFound();
  const [ind, staff, empOpts, settings, readiness] = await Promise.all([
    branchIndicators(b.id),
    db.employee.findMany({ where: { branchId: b.id, status: { not: "TERMINATED" } }, include: { position: true }, orderBy: { firstName: "asc" }, take: 50 }),
    employeeOptions(ctx),
    listResolvedSettings(ctx.orgId, b.id),
    branchReadiness(ctx.orgId, b.id),
  ]);
  const logo = await resolveLogo(ctx.orgId, b.id);
  const overrides = settings.filter((s) => s.source === "BRANCH_OVERRIDE");
  const canEdit = can(ctx, "organization:edit", b.id);
  const branchFields: FieldDef[] = [
                  { name: "code", label: "Código interno", required: true },
                  { name: "name", label: "Nombre", required: true },
                  { name: "address", label: "Dirección", full: true },
                  { name: "phone", label: "Teléfono", type: "tel" },
                  { name: "email", label: "Correo", type: "email" },
                  { name: "openedAt", label: "Fecha de apertura", type: "date" },
                  { name: "timezone", label: "Zona horaria propia", type: "select", options: SETTINGS_BY_KEY["general.timezone"]!.options!, emptyLabel: "Heredar de la organización" },
                  { name: "managerEmployeeId", label: "Responsable", type: "select", options: empOpts, emptyLabel: "Sin asignar" },
                  { name: "adminHours", label: "Horario administrativo" },
                  { name: "notes", label: "Notas", type: "textarea" },
                ];
  const canCorp = can(ctx, "organization:edit", null);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/empresa", label: "Empresa y sucursales" }}
        title={b.name}
        description={`Código ${b.code} · Ficha administrativa de la sucursal`}
        actions={
          <>
            <StatusBadge group="BranchStatus" value={b.status} />
            {canEdit && (
              <FormDialog
                title="Editar sucursal" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveBranchAction}
                hidden={{ id: b.id }}
                defaultValues={formValues(b, branchFields)}
                fields={branchFields}
              />
            )}
            {canCorp && b.status === "ACTIVE" && (
              <ConfirmAction action={setBranchStatusAction} payload={{ id: b.id, status: "SUSPENDED" }} label="Suspender" title="Suspender sucursal" message="La sucursal quedará suspendida. Su información e historial se conservan y puede reactivarse." reason reasonRequired variant="secondary" />
            )}
            {canCorp && b.status !== "ACTIVE" && (
              <ConfirmAction action={setBranchStatusAction} payload={{ id: b.id, status: "ACTIVE" }} label="Reactivar" title="Reactivar sucursal" message="La sucursal volverá a estar activa." reason />
            )}
            {canCorp && b.status === "SUSPENDED" && (
              <ConfirmAction action={setBranchStatusAction} payload={{ id: b.id, status: "ARCHIVED" }} label="Archivar" title="Archivar sucursal" message="La sucursal dejará de aparecer en la operación diaria. No se borra información." reason reasonRequired variant="danger" />
            )}
          </>
        }
      />
      <Section title="Logo de la sucursal" description="Se muestra arriba a la izquierda cuando se trabaja en esta sucursal y en sus PDF. Si no se carga, se usa el logo de la empresa.">
        <LogoUpload url={logoUrl(b.id, logo)} branchId={b.id} ownLogo={logo?.ownerBranchId === b.id} canEdit={canEdit} upload={uploadLogoAction} remove={removeLogoAction} fallbackNote="Esta sucursal aún no tiene logo propio: se muestra el de la empresa." />
      </Section>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Personal activo" value={ind.employees} href="/rh" />
        <StatCard label="Vacantes abiertas" value={ind.openVacancies} href="/reclutamiento" />
        <StatCard label="Tareas abiertas" value={ind.openTasks} href="/tareas" />
        <StatCard label="Mantenimiento pendiente" value={ind.pendingMaintenance} tone={ind.pendingMaintenance ? "warning" : "neutral"} href="/mantenimiento" />
        <StatCard label="Incidencias abiertas" value={ind.openIncidents} tone={ind.openIncidents ? "negative" : "neutral"} href="/calidad" />
        <StatCard label="Activos registrados" value={ind.assets} href="/mantenimiento/activos" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {readiness.some((r) => !r.done) && (
            <Section title="Puesta en marcha" description="La sucursal ya hereda toda la configuración corporativa. Complete estos pasos para que opere de forma independiente.">
              <ul className="space-y-2 text-sm">
                {readiness.map((r) => (
                  <li key={r.label} className="flex items-center gap-2">
                    <span className={r.done ? "text-positive" : "text-muted"} aria-hidden>{r.done ? "✓" : "○"}</span>
                    {r.done ? <span className="text-muted line-through">{r.label}</span> : <Link className="text-brand hover:underline" href={r.href}>{r.label}</Link>}
                    <span className="sr-only">{r.done ? "completado" : "pendiente"}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Información general">
            <DetailList
              items={[
                { label: "Responsable", value: b.manager ? <Link className="text-brand hover:underline" href={`/rh/empleados/${b.manager.id}`}>{fullName(b.manager)}</Link> : "Sin asignar" },
                { label: "Fecha de apertura", value: formatDate(b.openedAt) },
                { label: "Teléfono", value: b.phone },
                { label: "Correo", value: b.email },
                { label: "Dirección", value: b.address, full: true },
                { label: "Zona horaria", value: b.timezone ?? "Hereda la de la organización" },
                { label: "Horario administrativo", value: b.adminHours },
                { label: "Notas", value: b.notes, full: true },
              ]}
            />
          </Section>
          <Section title="Personal asignado" flush>
            <DataTable
              rows={staff}
              rowHref={(e) => `/rh/empleados/${e.id}`}
              empty={<EmptyState title="Sin personal asignado" description="Registre empleados en Recursos humanos y asígnelos a esta sucursal." />}
              columns={[
                { key: "n", header: "Empleado", cell: (e) => fullName(e) },
                { key: "p", header: "Puesto", cell: (e) => e.position?.title ?? "—" },
                { key: "s", header: "Estado", cell: (e) => <StatusBadge group="EmployeeStatus" value={e.status} /> },
              ]}
            />
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Configuración propia" description="Parámetros con excepción explícita para esta sucursal. El resto se hereda de la configuración corporativa.">
            {overrides.length === 0 ? (
              <p className="text-sm text-muted">Esta sucursal hereda toda la configuración corporativa.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {overrides.map((s) => (
                  <li key={s.key}>
                    <span className="font-medium">{s.label}</span>: {String(s.value)} <Badge tone="warning">{label("SettingSource", s.source)}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <Link className="mt-3 inline-block text-sm text-brand hover:underline" href={`/configuracion/parametros?sucursal=${b.id}`}>Administrar parámetros</Link>
          </Section>
          <Section title="Historial">
            <HistoryPanel entityType="Branch" entityId={b.id} orgId={ctx.orgId} />
          </Section>
        </div>
      </div>
    </div>
  );
}
