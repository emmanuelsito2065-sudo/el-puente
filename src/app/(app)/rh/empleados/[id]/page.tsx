import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { Badge } from "@/components/ui";
import { updateEmployeeAction, terminateEmployeeAction, setEmployeeStatusAction, addHistoryEventAction, addTrainingAction, rehireEmployeeAction, uploadEmployeePhotoAction, removeEmployeePhotoAction } from "@/app/actions/hr";
import { EmployeePhoto } from "@/components/shared/employee-photo";
import { structureQuick } from "../../../organizacion/quick";
import { employeeAccess, redactEmployee } from "@/modules/hr/service";
import { branchOptions, branchNameMap, departmentOptions, positionOptions, employeeOptions, userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime, toDateInput } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { fullName } from "@/lib/utils";
import { label, tone } from "@/lib/labels";
import { employeeFields } from "../../fields";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage(["hr:view", "hr:view_own"]);
  const { id } = await params;
  const raw = await db.employee.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: {
      position: true, department: true, manager: true, user: { select: { id: true, email: true, status: true } }, application: { select: { id: true, vacancyId: true } },
      history: { orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }] }, trainings: { orderBy: { createdAt: "desc" } },
      evaluations: { orderBy: { periodEnd: "desc" }, take: 5, include: { template: true } }, bonusAwards: { orderBy: { createdAt: "desc" }, take: 5, include: { plan: true } },
      shifts: { where: { startAt: { gte: new Date() }, status: "SCHEDULED" }, orderBy: { startAt: "asc" }, take: 7 },
    },
  });
  if (!raw) notFound();
  const access = employeeAccess(ctx, raw);
  if (!access.allowed) notFound();
  const e = redactEmployee(ctx, raw, access.isSelf);
  const showPrivate = access.isSelf || can(ctx, "hr:view_private", e.branchId);
  const showComp = access.isSelf || can(ctx, "hr:view_compensation", e.branchId);
  const canEdit = can(ctx, "hr:edit", e.branchId) && e.status !== "TERMINATED";
  const [bopts, bmap, dopts, popts, mopts, umap] = await Promise.all([
    branchOptions(ctx, "hr:edit"), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), employeeOptions(ctx), userNameMap(ctx.orgId),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const quick = canEdit && can(ctx, "structure:create") ? structureQuick({ branches: await branchOptions(ctx, "structure:create", { includeCorporate: true }), departments: dopts }) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        back={can(ctx, "hr:view") ? { href: "/rh", label: "Recursos humanos" } : undefined}
        title={fullName(e)}
        description={`${e.employeeNumber} · ${e.position?.title ?? "Sin puesto"} · ${bmap.get(e.branchId)}`}
        actions={
          <>
            <StatusBadge group="EmployeeStatus" value={e.status} />
            {canEdit && (
              <FormDialog wide title="Editar expediente" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={updateEmployeeAction} hidden={{ id: e.id }}
                fields={employeeFields({ branches: bopts, departments: dopts, positions: popts, managers: mopts.filter((m) => m.value !== e.id), canPrivate: can(ctx, "hr:view_private", e.branchId), canComp: can(ctx, "hr:edit_compensation", e.branchId), edit: true, quick })}
                defaultValues={{
                  firstName: e.firstName, lastName: e.lastName, employeeNumber: e.employeeNumber, branchId: e.branchId, employmentType: e.employmentType, secondLastName: e.secondLastName ?? "", email: e.email ?? "", phone: e.phone ?? "", departmentId: e.departmentId ?? "", positionId: e.positionId ?? "", managerId: e.managerId ?? "",
                  hireDate: toDateInput(e.hireDate), birthDate: toDateInput(e.birthDate), salary: e.salary ? e.salary.toFixed(2) : "", payPeriod: e.payPeriod ?? "", scheduleNotes: e.scheduleNotes ?? "",
                  rfc: e.rfc ?? "", curp: e.curp ?? "", nss: e.nss ?? "", address: e.address ?? "", emergencyContactName: e.emergencyContactName ?? "", emergencyContactPhone: e.emergencyContactPhone ?? "", emergencyRelation: e.emergencyRelation ?? "",
                }} />
            )}
            {canEdit && (
              <FormDialog title="Cambiar estado laboral" triggerLabel="Cambiar estado" triggerIcon="none" triggerVariant="secondary" action={setEmployeeStatusAction} hidden={{ id: e.id }} columns={1}
                defaultValues={{ status: e.status }}
                fields={[
                  { name: "status", label: "Estado", type: "select", required: true, options: [{ value: "ACTIVE", label: "Activo" }, { value: "ON_LEAVE", label: "Con permiso / licencia" }, { value: "SUSPENDED", label: "Suspendido" }] },
                  { name: "reason", label: "Motivo", type: "textarea", required: true },
                ]} />
            )}
            {can(ctx, "hr:terminate", e.branchId) && e.status !== "TERMINATED" && (
              <FormDialog title="Registrar terminación de la relación laboral" description="El expediente y su historial se conservan. Si tiene cuenta de acceso, se suspenderá." triggerLabel="Terminación" triggerIcon="none" triggerVariant="danger" action={terminateEmployeeAction} hidden={{ id: e.id }} columns={1}
                defaultValues={{ terminationDate: today }} submitLabel="Registrar terminación"
                fields={[{ name: "terminationDate", label: "Fecha efectiva", type: "date", required: true }, { name: "reason", label: "Motivo", type: "textarea", required: true }]} />
            )}
            {can(ctx, "hr:create", e.branchId) && e.status === "TERMINATED" && (
              <FormDialog title="Recontratar" triggerLabel="Recontratar" triggerIcon="none" action={rehireEmployeeAction} hidden={{ id: e.id }} columns={1} defaultValues={{ hireDate: today }}
                fields={[{ name: "hireDate", label: "Fecha de recontratación", type: "date", required: true }, { name: "reason", label: "Observaciones" }]} />
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-4">
            <EmployeePhoto employeeId={e.id} firstName={e.firstName} lastName={e.lastName} hasPhoto={!!e.photoDocumentId} canEdit={canEdit} upload={uploadEmployeePhotoAction} remove={removeEmployeePhotoAction} />
          </div>
          <Section title="Información laboral">
            <DetailList items={[
              { label: "Sucursal", value: bmap.get(e.branchId) },
              { label: "Departamento", value: e.department?.name },
              { label: "Puesto", value: e.position ? <Link className="text-brand hover:underline" href={`/organizacion/puestos/${e.position.id}`}>{e.position.title}</Link> : null },
              { label: "Responsable directo", value: e.manager ? fullName(e.manager) : null },
              { label: "Fecha de contratación", value: formatDate(e.hireDate) },
              { label: "Tipo de relación laboral", value: label("EmploymentType", e.employmentType) },
              { label: "Correo", value: e.email },
              { label: "Teléfono", value: e.phone },
              { label: "Horario de referencia", value: e.scheduleNotes, full: true },
              ...(e.status === "TERMINATED" ? [{ label: "Terminación", value: `${formatDate(e.terminationDate)} — ${e.terminationReason ?? ""}`, full: true }] : []),
              ...(e.application ? [{ label: "Origen", value: <Link className="text-brand hover:underline" href={`/reclutamiento/solicitudes/${e.application.id}`}>Proceso de reclutamiento</Link> }] : []),
            ]} />
          </Section>
          {showComp && (
            <Section title="Compensación" description="Información confidencial. Visible solo con permiso de compensación.">
              <DetailList items={[{ label: "Salario o compensación", value: e.salary ? formatMXN(e.salary) : "No registrado" }, { label: "Periodicidad", value: label("PayPeriod", e.payPeriod) }]} />
            </Section>
          )}
          {showPrivate && (
            <Section title="Datos personales" description="Datos personales protegidos (LFPDPPP). Solo personal autorizado.">
              <DetailList items={[
                { label: "Fecha de nacimiento", value: formatDate(e.birthDate) }, { label: "RFC", value: e.rfc }, { label: "CURP", value: e.curp }, { label: "NSS", value: e.nss },
                { label: "Domicilio", value: e.address, full: true },
                { label: "Contacto de emergencia", value: e.emergencyContactName ? `${e.emergencyContactName} (${e.emergencyRelation ?? "—"}) · ${e.emergencyContactPhone ?? ""}` : null, full: true },
              ]} />
            </Section>
          )}
          <Section title="Historial laboral" description="Registro permanente: contrataciones, cambios, capacitaciones, incidencias, reconocimientos y terminación." flush
            actions={canEdit ? (
              <FormDialog title="Registrar evento" triggerLabel="Registrar evento" triggerSize="sm" action={addHistoryEventAction} hidden={{ employeeId: e.id }} columns={1} defaultValues={{ type: "NOTE", effectiveDate: today }}
                fields={[
                  { name: "type", label: "Tipo", type: "select", required: true, options: [{ value: "INCIDENT", label: "Incidencia" }, { value: "RECOGNITION", label: "Reconocimiento" }, { value: "NOTE", label: "Nota" }] },
                  { name: "effectiveDate", label: "Fecha", type: "date", required: true },
                  { name: "description", label: "Descripción", type: "textarea", required: true },
                ]} />
            ) : null}>
            {e.history.length === 0 ? <EmptyState title="Sin eventos" /> : (
              <ul className="divide-y divide-border">
                {e.history.map((h) => (
                  <li key={h.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={tone("EmployeeEventType", h.type)}>{label("EmployeeEventType", h.type)}</Badge><span className="text-xs text-muted">{formatDate(h.effectiveDate)} · registrado por {h.createdById ? umap.get(h.createdById) : "Sistema"}</span></div>
                    <p className="mt-1 text-sm">{h.description}</p>
                    {h.type === "COMPENSATION_CHANGE" && !showComp ? <p className="text-xs text-muted">Detalle confidencial</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Capacitación" flush
            actions={canEdit ? (
              <FormDialog title="Registrar capacitación" triggerLabel="Agregar" triggerSize="sm" action={addTrainingAction} hidden={{ employeeId: e.id }}
                fields={[
                  { name: "name", label: "Capacitación", required: true, full: true }, { name: "provider", label: "Impartida por" }, { name: "hours", label: "Horas" },
                  { name: "startedAt", label: "Inicio", type: "date" }, { name: "completedAt", label: "Conclusión", type: "date" }, { name: "notes", label: "Notas", type: "textarea" },
                ]} />
            ) : null}>
            <DataTable rows={e.trainings} empty={<p className="px-5 py-4 text-sm text-muted">Sin capacitaciones registradas.</p>} columns={[
              { key: "n", header: "Capacitación", cell: (t) => t.name }, { key: "p", header: "Proveedor", cell: (t) => t.provider ?? "—" },
              { key: "h", header: "Horas", align: "right", cell: (t) => t.hours?.toString() ?? "—" }, { key: "c", header: "Conclusión", cell: (t) => formatDate(t.completedAt) },
            ]} />
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Employee" entityId={e.id} title="Expediente documental" />
        </div>
        <div className="space-y-6">
          <Section title="Cuenta de acceso">
            {e.user ? (
              <p className="text-sm">{e.user.email} · <StatusBadge group="UserStatus" value={e.user.status} />{can(ctx, "users:view") && <> · <Link className="text-brand hover:underline" href={`/configuracion/usuarios/${e.user.id}`}>Ver cuenta</Link></>}</p>
            ) : <p className="text-sm text-muted">Sin cuenta. Un empleado no necesita cuenta para tener expediente. {can(ctx, "users:create") && <Link className="text-brand hover:underline" href="/configuracion/usuarios">Crear cuenta</Link>}</p>}
          </Section>
          <Section title="Próximos turnos">
            {e.shifts.length === 0 ? <p className="text-sm text-muted">Sin turnos programados.</p> : <ul className="space-y-1 text-sm">{e.shifts.map((s) => <li key={s.id}>{formatDateTime(s.startAt)} – {formatDateTime(s.endAt).slice(-5)}</li>)}</ul>}
          </Section>
          <Section title="Evaluaciones recientes">
            {e.evaluations.length === 0 ? <p className="text-sm text-muted">Sin evaluaciones.</p> : <ul className="space-y-1 text-sm">{e.evaluations.map((v) => <li key={v.id}><Link className="hover:text-brand" href={`/desempeno/evaluaciones/${v.id}`}>{v.template.name}</Link> · {formatDate(v.periodEnd)} · {v.overallScore ? `${v.overallScore.toFixed(2)}/5` : label("EvaluationStatus", v.status)}</li>)}</ul>}
          </Section>
          {showComp && (
            <Section title="Bonos">
              {e.bonusAwards.length === 0 ? <p className="text-sm text-muted">Sin bonos.</p> : <ul className="space-y-1 text-sm">{e.bonusAwards.map((b) => <li key={b.id}>{b.plan.name} · {formatMXN(b.finalAmount)} · <StatusBadge group="BonusAwardStatus" value={b.status} /></li>)}</ul>}
            </Section>
          )}
          {can(ctx, "hr:view", e.branchId) && <Section title="Auditoría del expediente"><HistoryPanel entityType="Employee" entityId={e.id} orgId={ctx.orgId} /></Section>}
        </div>
      </div>
    </div>
  );
}
