import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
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
    { name: "description", label: "Responsabilidad / actividad", type: "textarea" as const, required: true, rows: 2 },
    { name: "frequency", label: "Frecuencia", type: "select" as const, options: options("Frequency"), required: true },
    { name: "evidence", label: "Evidencia esperada" },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/organizacion/puestos" className="text-sm text-muted hover:text-ink">← Puestos</Link>
          <h2 className="mt-1 text-lg font-semibold">{p.title}</h2>
          <p className="text-sm text-muted">{p.department?.name ?? "Sin departamento"} · {branchLabel(bmap, p.branchId)}{p.archivedAt ? " · Archivado" : ""}</p>
        </div>
        <div className="flex gap-2">
          {canEdit && <FormDialog wide title="Editar puesto" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={savePositionAction} hidden={{ id: p.id }} fields={positionFields(bopts, dopts, popts.filter((o) => o.value !== p.id))}
            defaultValues={{ ...p, branchId: p.branchId ?? "CORPORATE", departmentId: p.departmentId ?? "", reportsToId: p.reportsToId ?? "", headcount: String(p.headcount) }} />}
          {can(ctx, p.archivedAt ? "structure:restore" : "structure:archive", p.branchId) && (
            <ConfirmAction action={archivePositionAction} payload={{ id: p.id, archived: !p.archivedAt }} label={p.archivedAt ? "Restaurar" : "Archivar"} title={p.archivedAt ? "Restaurar puesto" : "Archivar puesto"} message="El historial se conserva." />
          )}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Descripción del puesto">
            <DetailList items={[
              { label: "Superior inmediato", value: p.reportsTo ? <Link className="text-brand hover:underline" href={`/organizacion/puestos/${p.reportsTo.id}`}>{p.reportsTo.title}</Link> : "Nivel superior" },
              { label: "Subordinados", value: p.subordinates.map((s) => s.title).join(", ") || "Ninguno" },
              { label: "Plazas autorizadas", value: `${p.employees.length} ocupadas de ${p.headcount}` },
              { label: "Objetivo", value: <span className="prose-content">{p.objective}</span>, full: true },
              { label: "Funciones", value: <span className="prose-content">{p.functions}</span>, full: true },
              { label: "Requisitos", value: <span className="prose-content">{p.requirements}</span>, full: true },
              { label: "Indicadores", value: <span className="prose-content">{p.indicators}</span>, full: true },
              { label: "Autoridad", value: <span className="prose-content">{p.authority}</span>, full: true },
            ]} />
          </Section>
          <Section title="Responsabilidades y actividades" description="Qué debe hacer el puesto y con qué frecuencia." flush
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
                        <FormDialog title="Editar responsabilidad" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" columns={1} action={saveResponsibilityAction} hidden={{ id: r.id, positionId: p.id }} defaultValues={{ ...r, evidence: r.evidence ?? "" }} fields={respFields} />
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
