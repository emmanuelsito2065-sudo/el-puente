import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState, Section, StatusBadge, listParams } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { FileButton } from "@/components/shared/file-button";
import { createTrainingPlanAction, saveMaterialAction, attachMaterialFileAction } from "@/app/actions/training";
import { branchNameMap, employeeOptions, positionOptions } from "@/server/services/lookups";
import { TRAINING_EDIT } from "@/modules/training/service";
import { formatDate } from "@/lib/dates";
import { label, tone } from "@/lib/labels";
import { fullName } from "@/lib/utils";
import { planFields, materialFields } from "./fields";

export const metadata = { title: "Capacitación" };

export default async function TrainingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const p = listParams(await searchParams);
  const status = p.get("estado") ?? "IN_PROGRESS";
  const scope = branchScope(ctx, "recruitment:view");
  const positionId = p.get("puesto");
  const [plans, bmap, employees, positions, procedures] = await Promise.all([
    db.trainingPlan.findMany({ where: { organizationId: ctx.orgId, ...scope, ...(status !== "ALL" ? { status: status as "IN_PROGRESS" } : {}) }, orderBy: { startDate: "desc" }, include: { items: { select: { doneAt: true } } } }),
    branchNameMap(ctx.orgId),
    employeeOptions(ctx, TRAINING_EDIT, ctx.activeBranchId),
    positionOptions(ctx.orgId),
    db.procedure.findMany({ where: { organizationId: ctx.orgId, status: { not: "ARCHIVED" } }, orderBy: { code: "asc" }, select: { id: true, code: true, title: true, branchId: true } }),
  ]);
  const visiblePositions = positions.filter((o) => o.scope == null || !ctx.activeBranchId || o.scope === ctx.activeBranchId);
  const people = await db.employee.findMany({ where: { id: { in: [...plans.map((x) => x.employeeId), ...plans.map((x) => x.trainerEmployeeId).filter((x): x is string => !!x)] } }, select: { id: true, firstName: true, lastName: true, secondLastName: true, position: { select: { title: true } } } });
  const person = (id: string | null) => people.find((x) => x.id === id);
  const materials = positionId ? await db.trainingMaterial.findMany({ where: { organizationId: ctx.orgId, positionId, archivedAt: null }, orderBy: [{ audience: "asc" }, { sortOrder: "asc" }] }) : [];
  const docs = materials.some((m) => m.documentId) ? await db.document.findMany({ where: { id: { in: materials.map((m) => m.documentId).filter((x): x is string => !!x) } }, select: { id: true, currentVersionId: true } }) : [];
  const selPos = positions.find((x) => x.value === positionId);
  const canEditMaterial = selPos ? can(ctx, TRAINING_EDIT, selPos.scope ?? ctx.activeBranchId) : false;
  const procOpts = procedures.filter((x) => !selPos || x.branchId == null || x.branchId === selPos.scope).map((x) => ({ value: x.id, label: `${x.code} · ${x.title}` }));

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="text-sm text-muted">Cada colaborador nuevo tiene su plan: lo que debe aprender (se palomea), su material de apoyo, quién lo capacita y la evaluación al final de la prueba. Al contratar desde Reclutamiento el plan se crea solo.</p>
          {employees.length > 0 && can(ctx, TRAINING_EDIT, ctx.activeBranchId ?? undefined) && (
            <FormDialog wide title="Nuevo plan de capacitación" triggerLabel="Nuevo plan" action={createTrainingPlanAction} redirectTo="/reclutamiento/capacitacion/" redirectWithId
              defaultValues={{ startDate: new Date().toISOString().slice(0, 10), duration: "1M" }} fields={planFields(employees)} />
          )}
        </div>
        <ListFilters filters={[{ name: "estado", label: "Mostrar", type: "select", allLabel: "En capacitación", options: [{ value: "COMPLETED", label: "Terminados" }, { value: "CANCELLED", label: "Cancelados" }, { value: "ALL", label: "Todos" }] }]} />
        <DataTable rows={plans} rowHref={(x) => `/reclutamiento/capacitacion/${x.id}`}
          empty={<EmptyState title="No hay planes de capacitación" description="Cree un plan con «Nuevo plan», o contrate a alguien desde Reclutamiento y el plan se crea automáticamente." />}
          columns={[
            { key: "e", header: "Colaborador", cell: (x) => { const e = person(x.employeeId); return e ? fullName(e) : "—"; } },
            { key: "p", header: "Puesto", cell: (x) => person(x.employeeId)?.position?.title ?? "—" },
            { key: "b", header: "Sucursal", cell: (x) => bmap.get(x.branchId) },
            { key: "t", header: "Capacita", cell: (x) => { const t = person(x.trainerEmployeeId); return t ? fullName(t) : <span className="text-warning">Por definir</span>; } },
            { key: "d", header: "Periodo", cell: (x) => `${formatDate(x.startDate)} – ${formatDate(x.endDate)}` },
            { key: "a", header: "Aprendido", align: "right", cell: (x) => (x.items.length ? `${Math.round((x.items.filter((i) => i.doneAt).length / x.items.length) * 100)}%` : "—") },
            { key: "s", header: "Estado", cell: (x) => <StatusBadge group="TrainingPlanStatus" value={x.status} /> },
          ]} />
      </Card>

      <Section title="Material de apoyo por puesto" info="Se organiza por puesto: todos los que ocupen ese puesto ven el mismo material en su plan. Marque si es para el colaborador o para quien capacita."
        description="Manuales, videos, imágenes de cómo deben verse las áreas, documentos, enlaces y procedimientos paso a paso." flush
        actions={canEditMaterial && selPos ? <FormDialog wide title="Agregar material de apoyo" triggerLabel="Agregar material" triggerSize="sm" action={saveMaterialAction} defaultValues={{ positionId: selPos.value, audience: "EMPLOYEE", kind: "DOCUMENT" }} fields={materialFields(visiblePositions, procOpts)} /> : null}>
        <ListFilters filters={[{ name: "puesto", label: "Puesto", type: "select", allLabel: "Elija un puesto…", options: visiblePositions.map((o) => ({ value: o.value, label: o.label })) }]} />
        {!positionId ? <p className="px-5 py-4 text-sm text-muted">Elija un puesto para ver y agregar su material de apoyo.</p>
          : materials.length === 0 ? <EmptyState title="Este puesto aún no tiene material" description="Agregue manuales, videos, fotos de cómo debe verse el área o procedimientos paso a paso." />
          : (["EMPLOYEE", "TRAINER"] as const).map((aud) => {
            const list = materials.filter((m) => m.audience === aud);
            if (!list.length) return null;
            return (
              <div key={aud} className="border-t border-border">
                <p className="bg-canvas px-5 py-2 text-xs font-semibold uppercase text-muted">{label("MaterialAudience", aud)}</p>
                <ul className="divide-y divide-border">
                  {list.map((m) => {
                    const ver = docs.find((d) => d.id === m.documentId)?.currentVersionId;
                    return (
                      <li key={m.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{m.title} <Badge tone={tone("MaterialAudience", m.audience)}>{label("MaterialKind", m.kind)}</Badge></p>
                          {m.description && <p className="text-xs text-muted">{m.description}</p>}
                          <div className="mt-1 flex flex-wrap gap-3 text-xs">
                            {m.url && <a className="text-brand hover:underline" href={m.url} target="_blank" rel="noreferrer noopener">Abrir enlace ↗</a>}
                            {ver && <a className="text-brand hover:underline" href={`/api/files/${ver}?inline=1`} target="_blank" rel="noreferrer">Ver archivo</a>}
                            {m.procedureId && <Link className="text-brand hover:underline" href={`/procedimientos/${m.procedureId}`}>Ver paso a paso</Link>}
                          </div>
                        </div>
                        {canEditMaterial && (
                          <div className="flex flex-wrap gap-1">
                            {m.kind !== "LINK" && m.kind !== "PROCEDURE" && <FileButton action={attachMaterialFileAction} hidden={{ materialId: m.id }} label={ver ? "Cambiar archivo" : "Adjuntar archivo"} accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt,.mp4,.webm,.mov" />}
                            <FormDialog wide title="Editar material" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveMaterialAction} hidden={{ id: m.id }}
                              defaultValues={{ positionId: m.positionId, audience: m.audience, title: m.title, kind: m.kind, url: m.url ?? "", procedureId: m.procedureId ?? "", description: m.description ?? "" }} fields={materialFields(visiblePositions, procOpts)} />
                            <ConfirmAction action={saveMaterialAction} payload={{ id: m.id, positionId: m.positionId, audience: m.audience, title: m.title, kind: m.kind, url: m.url, procedureId: m.procedureId, description: m.description, archived: true }} label="Quitar" variant="ghost" title="Quitar material" message="Dejará de mostrarse en los planes. Queda en el historial." />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
      </Section>
    </div>
  );
}
