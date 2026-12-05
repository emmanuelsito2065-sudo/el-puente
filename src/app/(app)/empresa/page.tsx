import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, scopesFor, ORG } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { LogoUpload } from "@/components/shared/logo-upload";
import { resolveLogo, logoUrl } from "@/modules/organization/logo";
import { updateOrganizationAction, saveBranchAction, uploadLogoAction, removeLogoAction } from "@/app/actions/organization";
import { employeeOptions } from "@/server/services/lookups";
import { SETTINGS_BY_KEY } from "@/lib/settings-registry";
import { formatDate } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import type { FieldDef } from "@/components/shared/entity-form";
import { formValues } from "@/lib/form-values";

export const metadata = { title: "Empresa y sucursales" };

const tzOptions = SETTINGS_BY_KEY["general.timezone"]!.options!;

export default async function CompanyPage() {
  const ctx = await requirePage("organization:view");
  const scopes = scopesFor(ctx, "organization:view");
  const [org, branches, empOpts] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } }),
    db.branch.findMany({
      where: { organizationId: ctx.orgId, ...(scopes === ORG ? {} : { id: { in: scopes } }) },
      orderBy: [{ archivedAt: "asc" }, { name: "asc" }],
      include: { manager: true, _count: { select: { employees: { where: { status: { in: ["ACTIVE", "ON_LEAVE"] } } } } } },
    }),
    employeeOptions(ctx),
  ]);
  const orgLogo = await resolveLogo(ctx.orgId, null);

  const orgFields: FieldDef[] = [
              { name: "name", label: "Nombre comercial", required: true },
              { name: "legalName", label: "Razón social" },
              { name: "rfc", label: "RFC" },
              { name: "taxRegime", label: "Régimen fiscal" },
              { name: "address", label: "Domicilio fiscal", full: true },
              { name: "phone", label: "Teléfono", type: "tel" },
              { name: "email", label: "Correo", type: "email" },
              { name: "website", label: "Sitio web" },
              { name: "timezone", label: "Zona horaria", type: "select", options: tzOptions, required: true },
              { name: "adminHours", label: "Horario administrativo" },
            ];

  const branchFields: FieldDef[] = [
    { name: "code", label: "Código interno", required: true, placeholder: "P. ej. CENTRO" },
    { name: "name", label: "Nombre", required: true, placeholder: "Dulcería y Abarrotes El Puente — Sucursal …" },
    { name: "address", label: "Dirección", full: true },
    { name: "phone", label: "Teléfono", type: "tel" },
    { name: "email", label: "Correo", type: "email" },
    { name: "openedAt", label: "Fecha de apertura", type: "date" },
    { name: "timezone", label: "Zona horaria propia", type: "select", options: tzOptions, emptyLabel: "Heredar de la organización" },
    { name: "managerEmployeeId", label: "Responsable", type: "select", options: empOpts, emptyLabel: "Sin asignar", help: empOpts.length ? undefined : "Registre empleados en Recursos humanos para poder asignar responsables." },
    { name: "adminHours", label: "Horario administrativo" },
    { name: "notes", label: "Notas", type: "textarea" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Empresa y sucursales" description="Información legal y comercial de la organización, y administración de sus sucursales." />

      <Section
        title="Datos de la organización"
        actions={can(ctx, "organization:edit", null) ? (
          <FormDialog
            title="Editar datos de la organización"
            triggerLabel="Editar"
            triggerIcon="edit"
            triggerVariant="secondary"
            action={updateOrganizationAction}
            defaultValues={formValues(org, orgFields)}
            fields={orgFields}
          />
        ) : null}
      >
        <DetailList
          columns={3}
          items={[
            { label: "Nombre comercial", value: org.name },
            { label: "Razón social", value: org.legalName },
            { label: "RFC", value: org.rfc },
            { label: "Régimen fiscal", value: org.taxRegime },
            { label: "Teléfono", value: org.phone },
            { label: "Correo", value: org.email },
            { label: "Domicilio fiscal", value: org.address, full: true },
            { label: "Zona horaria", value: org.timezone },
            { label: "Moneda", value: `${org.currency} (peso mexicano)` },
            { label: "Horario administrativo", value: org.adminHours },
          ]}
        />
      </Section>

      <Section title="Logo de la empresa" description="Se usa en «Toda la empresa (consolidado)», en los PDF corporativos y en las sucursales que no tengan logo propio.">
        <LogoUpload url={logoUrl(null, orgLogo)} branchId={null} ownLogo={!!orgLogo} canEdit={can(ctx, "organization:edit", null)} upload={uploadLogoAction} remove={removeLogoAction} />
      </Section>

      <Section
        title="Sucursales"
        description="Las sucursales no se eliminan: se suspenden o archivan para conservar su historial."
        flush
        actions={can(ctx, "organization:create", null) ? (
          <FormDialog wide title="Nueva sucursal" description="La nueva sucursal hereda automáticamente toda la configuración corporativa (procedimientos, turnos, listas, categorías, parámetros). Opcionalmente puede copiar lo propio de otra sucursal. Nunca se copian datos operativos: personal, finanzas, tareas o documentos de otra sucursal."
            triggerLabel="Nueva sucursal" action={saveBranchAction} redirectTo="/empresa/sucursales/" redirectWithId
            fields={[
              ...branchFields,
              { name: "templateBranchId", label: "Copiar configuración propia de (opcional)", type: "select", full: true, emptyLabel: "No copiar: solo heredar lo corporativo", options: branches.filter((b) => !b.archivedAt).map((b) => ({ value: b.id, label: b.name.replace("Dulcería y Abarrotes El Puente — ", "") })) },
              { name: "copy", label: "Qué copiar de la sucursal modelo", type: "multicheck", help: "Solo aplica si eligió una sucursal modelo. Los procedimientos se copian como borrador para que la nueva sucursal los apruebe.", options: [
                { value: "SETTINGS", label: "Parámetros propios (excepciones)" }, { value: "STRUCTURE", label: "Departamentos y puestos propios" },
                { value: "SHIFTS", label: "Turnos propios" }, { value: "CHECKLISTS", label: "Listas de verificación propias" }, { value: "PROCEDURES", label: "Procedimientos propios y excepciones" },
              ] },
            ]}
            defaultValues={{ copy: ["SETTINGS", "STRUCTURE", "SHIFTS", "CHECKLISTS", "PROCEDURES"] }} />
        ) : null}
      >
        <DataTable
          rows={branches}
          rowHref={(b) => `/empresa/sucursales/${b.id}`}
          empty={<EmptyState title="Sin sucursales" />}
          columns={[
            { key: "name", header: "Sucursal", cell: (b) => b.name },
            { key: "code", header: "Código", cell: (b) => b.code },
            { key: "manager", header: "Responsable", cell: (b) => (b.manager ? fullName(b.manager) : <span className="text-muted">Sin asignar</span>) },
            { key: "staff", header: "Personal activo", align: "right", cell: (b) => b._count.employees },
            { key: "opened", header: "Apertura", cell: (b) => formatDate(b.openedAt) },
            { key: "status", header: "Estado", cell: (b) => <StatusBadge group="BranchStatus" value={b.status} /> },
          ]}
        />
      </Section>
      <p className="text-xs text-muted">
        La configuración heredable por sucursal se administra en <Link className="text-brand hover:underline" href="/configuracion/parametros">Configuración › Parámetros</Link>.
      </p>
    </div>
  );
}
