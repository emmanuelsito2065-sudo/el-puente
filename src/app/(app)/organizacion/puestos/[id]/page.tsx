import Link from "next/link";
import { notFound } from "next/navigation";
import { formValues } from "@/lib/form-values";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { PdfButton } from "@/components/shared/pdf-button";
import { savePositionAction, saveResponsibilityAction, deleteResponsibilityAction, archivePositionAction } from "@/app/actions/structure";
import { branchOptions, branchNameMap, branchLabel, departmentOptions, positionOptions } from "@/server/services/lookups";
import { options, label } from "@/lib/labels";
import { fullName } from "@/lib/utils";
import { positionFields } from "../fields";

export default async function PositionDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("structure:view");
  const { id } = await params;
  const p = await db.position.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { department: true, reportsTo: true, subordinates: { where: { archivedAt: null } }, responsibilities: { orderBy: { sortOrder: "asc" } }, employees: { where: { status: { not: "TERMINATED" } } } },
  });
  if (!p || !canRead(ctx, "structure:view", p.branchId, true)) notFound();
  const [bopts, bmap, dopts, popts, procedures] = await Promise.all([
    branchOptions(ctx, "structure:create", { includeCorporate: true }), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId),
    db.procedure.findMany({ where: { organizationId: ctx.orgId, positionId: p.id, status: { not: "ARCHIVED" } }, select: { id: true, title: true, code: true } }),
  ]);
  const canEdit = can(ctx, "structure:edit", p.branchId) && !p.archivedAt;
  const respFields = [
    { name: "description", label: "Responsabilidad", type: "textarea" as const, required: true, rows: 2, placeholder: "P. ej. Cuadrar la caja al cierre del turno.", info: "Escríbala como una acción concreta que se pueda revisar." },
    { name: "frequency", label: "Cada cuándo", type: "select" as const, options: options("Frequency"), required: true, info: "Con qué frecuencia se hace: diario, semanal, mensual…" },
    { name: "evidence", label: "Cómo se comprueba (opcional)", placeholder: "P. ej. Corte de caja firmado", info: "Lo que demuestra que se hizo: un formato, una foto, un reporte." },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/organizacion/puestos" className="text-sm text-muted hover:text-ink">← Descripción de puestos</Link>
          <h2 className="mt-1 text-lg font-semibold">{p.title}</h2>
          <p className="text-sm text-muted">{p.department?.name ?? "Sin departamento"} · {branchLabel(bmap, p.branchId)}{p.archivedAt ? " · Archivado" : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PdfButton doc="descripcion-puesto" params={{ puesto: p.id }} label="PDF del puesto" title="Descripción del puesto en PDF" receipt receiptLabel="Incluir «Recibí» para que el colaborador firme"
            choose={{ name: "colaborador", label: "Colaborador", options: [...p.employees.map((e) => ({ value: e.id, label: fullName(e) })), { value: "", label: "Sin colaborador (formato en blanco)" }], help: "El PDF lleva el nombre del colaborador, su jefe directo y la fecha. Elija «Sin colaborador» para un formato general del puesto." }}
            description="Incluye objetivo, jefe directo, responsabilidades por frecuencia, perfil y habilidades. Para entregarlo al colaborador y guardar su firma." />
          {canEdit && <FormDialog wide title="Editar puesto" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={savePositionAction} hidden={{ id: p.id }} fields={positionFields(bopts, dopts, popts.filter((o) => o.value !== p.id))}
            defaultValues={formValues(p, positionFields(bopts, dopts, popts), { branchId: p.branchId ?? "CORPORATE" })} />}
          {can(ctx, p.archivedAt ? "structure:restore" : "structure:archive", p.branchId) && (
            <ConfirmAction action={archivePositionAction} payload={{ id: p.id, archived: !p.archivedAt }} label={p.archivedAt ? "Restaurar" : "Archivar"} title={p.archivedAt ? "Restaurar puesto" : "Archivar puesto"} message="El historial se conserva." />
          )}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Descripción del puesto" info="Esto es lo que se entrega al colaborador. El jefe directo sale del organigrama; para cambiarlo use «Editar» o el organigrama.">
            <DetailList items={[
              { label: "Jefe directo", value: p.reportsTo ? <Link className="text-brand hover:underline" href={`/organizacion/puestos/${p.reportsTo.id}`}>{p.reportsTo.title}</Link> : "Nivel superior" },
              { label: "Puestos a su cargo", value: p.subordinates.map((s) => s.title).join(", ") || "Ninguno" },
              { label: "Plazas", value: `${p.employees.length} ocupadas de ${p.headcount}` },
              { label: "Objetivo del puesto", value: p.objective ? <span className="prose-content">{p.objective}</span> : <span className="text-muted">Pendiente — use «Editar» para escribirlo.</span>, full: true },
              { label: "Perfil y habilidades", value: p.requirements ? <span className="prose-content">{p.requirements}</span> : <span className="text-muted">Pendiente.</span>, full: true },
              ...(p.functions ? [{ label: "Funciones generales", value: <span className="prose-content">{p.functions}</span>, full: true }] : []),
              ...(p.indicators ? [{ label: "Cómo se mide", value: <span className="prose-content">{p.indicators}</span>, full: true }] : []),
              ...(p.authority ? [{ label: "Qué puede decidir", value: <span className="prose-content">{p.authority}</span>, full: true }] : []),
            ]} />
          </Section>
          <Section title="Responsabilidades" info="Se escriben una sola vez aquí. Aparecen en «Mis responsabilidades» del colaborador, en su PDF, en la lista de lo que debe aprender (Capacitación) y en los criterios de su evaluación (Desempeño)." description="Qué debe hacer quien ocupa el puesto y cada cuándo." flush
            actions={canEdit ? <FormDialog title="Nueva responsabilidad" triggerLabel="Agregar" triggerSize="sm" columns={1} action={saveResponsibilityAction} hidden={{ positionId: p.id }} defaultValues={{ frequency: "DAILY" }} fields={respFields} /> : null}>
            {p.responsibilities.length === 0 ? <EmptyState title="Sin responsabilidades registradas" description="Documente las actividades diarias, semanales y mensuales del puesto." /> : (
              <ul className="divide-y divide-border">
                {p.responsibilities.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{r.description}</p>
                      <p className="text-xs text-muted">{label("Frequency", r.frequency)}{r.evidence ? ` · Evidencia: ${r.evidence}` : ""}</p>
                    </div>
                    {canEdit && (
                      <div className="flex gap-1">
                        <FormDialog title="Editar responsabilidad" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" columns={1} action={saveResponsibilityAction} hidden={{ id: r.id, positionId: p.id }} defaultValues={formValues(r, respFields)} fields={respFields} />
                        <ConfirmAction action={deleteResponsibilityAction} payload={{ id: r.id }} label="Quitar" title="Quitar responsabilidad" message="Se eliminará de la descripción del puesto (queda registro en el historial)." variant="ghost" />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Ocupantes">
            {p.employees.length === 0 ? <p className="text-sm text-muted">Sin personal asignado.</p> : (
              <ul className="space-y-2 text-sm">{p.employees.map((e) => <li key={e.id} className="flex items-center justify-between gap-2"><Link className="hover:text-brand" href={`/rh/empleados/${e.id}`}>{fullName(e)}</Link><StatusBadge group="EmployeeStatus" value={e.status} /></li>)}</ul>
            )}
          </Section>
          <Section title="Procedimientos asignados">
            {procedures.length === 0 ? <p className="text-sm text-muted">Ninguno.</p> : <ul className="space-y-1 text-sm">{procedures.map((x) => <li key={x.id}><Link className="hover:text-brand" href={`/procedimientos/${x.id}`}>{x.code} · {x.title}</Link></li>)}</ul>}
          </Section>
          <Section title="Historial"><HistoryPanel entityType="Position" entityId={p.id} orgId={ctx.orgId} /></Section>
        </div>
      </div>
    </div>
  );
}
