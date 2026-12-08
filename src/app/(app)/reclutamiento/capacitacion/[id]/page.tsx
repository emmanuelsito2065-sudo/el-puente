import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Badge } from "@/components/ui";
import { Section, StatusBadge, PageHeader, DetailList } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { PdfButton } from "@/components/shared/pdf-button";
import { HistoryPanel } from "@/components/shared/history";
import { CheckItem } from "@/components/training/check-item";
import { savePlanItemAction, deletePlanItemAction, evaluatePlanAction, cancelPlanAction, updatePlanTrainerAction } from "@/app/actions/training";
import { canViewPlan, TRAINING_EDIT } from "@/modules/training/service";
import { branchNameMap, employeeOptions } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { label, options } from "@/lib/labels";
import { fullName } from "@/lib/utils";

export const metadata = { title: "Plan de capacitación" };

export default async function TrainingPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("recruitment:view");
  const { id } = await params;
  const plan = await db.trainingPlan.findFirst({ where: { id, organizationId: ctx.orgId }, include: { items: { orderBy: [{ week: "asc" }, { sortOrder: "asc" }] } } });
  if (!plan || !canViewPlan(ctx, plan)) notFound();
  const [emp, trainer, bmap] = await Promise.all([
    db.employee.findFirst({ where: { id: plan.employeeId }, include: { position: true } }),
    plan.trainerEmployeeId ? db.employee.findFirst({ where: { id: plan.trainerEmployeeId } }) : null,
    branchNameMap(ctx.orgId),
  ]);
  if (!emp) notFound();
  const canEdit = can(ctx, TRAINING_EDIT, plan.branchId);
  const isTrainee = ctx.user.employeeId === plan.employeeId;
  const canCheck = plan.status === "IN_PROGRESS" && (canEdit || (!!ctx.user.employeeId && ctx.user.employeeId === plan.trainerEmployeeId));
  const materials = plan.positionId ? await db.trainingMaterial.findMany({ where: { organizationId: ctx.orgId, positionId: plan.positionId, archivedAt: null, ...(isTrainee && !canEdit ? { audience: "EMPLOYEE" } : {}) }, orderBy: [{ audience: "asc" }, { sortOrder: "asc" }] }) : [];
  const docs = materials.some((m) => m.documentId) ? await db.document.findMany({ where: { id: { in: materials.map((m) => m.documentId).filter((x): x is string => !!x) } }, select: { id: true, currentVersionId: true } }) : [];
  const trainers = canEdit ? (await employeeOptions(ctx, TRAINING_EDIT, plan.branchId)).filter((o) => o.value !== emp.id) : [];
  const done = plan.items.filter((i) => i.doneAt).length;
  const pct = plan.items.length ? Math.round((done / plan.items.length) * 100) : 0;
  const today = new Date(new Date().toISOString().slice(0, 10));
  const daysLeft = Math.ceil((plan.endDate.getTime() - today.getTime()) / 86_400_000);
  const weeks = [...new Set(plan.items.map((i) => i.week))].sort((a, b) => a - b);
  const itemFields = [
    { name: "title", label: "Tema que debe aprender", required: true, full: true, placeholder: "P. ej. Acomodar el refrigerador de bebidas según el planograma" },
    { name: "week", label: "Semana", type: "select" as const, required: true, options: Array.from({ length: 13 }, (_, i) => ({ value: String(i + 1), label: `Semana ${i + 1}` })), info: "En qué semana del periodo de prueba se enseña." },
    { name: "notes", label: "Notas (opcional)", type: "textarea" as const, rows: 2, full: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/reclutamiento/capacitacion", label: "Capacitación" }} title={`Capacitación — ${fullName(emp)}`}
        description={`${emp.position?.title ?? "Sin puesto"} · ${bmap.get(plan.branchId) ?? ""} · del ${formatDate(plan.startDate)} al ${formatDate(plan.endDate)}`}
        actions={<>
          <StatusBadge group="TrainingPlanStatus" value={plan.status} />
          <PdfButton doc="capacitacion" id={plan.id} label="PDF" title="Plan de capacitación en PDF" receipt receiptLabel="Incluir «Recibí capacitación» para que firme el colaborador"
            description="Incluye la lista de lo que debe aprender (con lo ya aprendido), el material de apoyo para el colaborador y, si ya se registró, la evaluación final." />
          {canEdit && plan.status === "IN_PROGRESS" && (
            <FormDialog title="Quién capacita y objetivo" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" columns={1} action={updatePlanTrainerAction} hidden={{ id: plan.id }}
              defaultValues={{ trainerEmployeeId: plan.trainerEmployeeId ?? "", goal: plan.goal ?? "" }}
              fields={[{ name: "trainerEmployeeId", label: "¿Quién lo capacita?", type: "select", options: trainers, emptyLabel: "Por definir" }, { name: "goal", label: "Objetivo", type: "textarea", rows: 3 }]} />
          )}
          {canEdit && plan.status === "IN_PROGRESS" && <ConfirmAction action={cancelPlanAction} payload={{ id: plan.id }} label="Cancelar plan" variant="ghost" title="Cancelar plan de capacitación" message="El plan dejará de estar activo. Lo aprendido queda registrado." />}
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Lo que debe aprender" info="La lista sale de las responsabilidades y procedimientos de su puesto. Palomee cada tema cuando la persona ya lo hace bien sola. Queda registrado quién lo palomeó y cuándo."
            description={`${done} de ${plan.items.length} temas aprendidos`}
            actions={canEdit && plan.status === "IN_PROGRESS" ? <FormDialog title="Agregar tema" triggerLabel="Agregar tema" triggerSize="sm" columns={1} action={savePlanItemAction} hidden={{ planId: plan.id }} defaultValues={{ week: String(weeks.at(-1) ?? 1) }} fields={itemFields} /> : null}>
            <div className="mb-4 h-3 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance">
              <div className="h-3 rounded-full bg-positive" style={{ width: `${pct}%` }} />
            </div>
            {plan.items.length === 0 ? <p className="text-sm text-muted">Sin temas. {emp.positionId ? "El puesto aún no tiene responsabilidades: agréguelas en Organización → Descripción de puestos, o agregue temas aquí." : "El colaborador no tiene puesto asignado; agregue los temas a mano."}</p> : weeks.map((w) => (
              <div key={w} className="mb-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted">Semana {w}</p>
                <ul className="divide-y divide-border rounded-md border border-border px-3">
                  {plan.items.filter((i) => i.week === w).map((i) => (
                    <li key={i.id} className="flex items-start justify-between gap-2">
                      <CheckItem id={i.id} done={!!i.doneAt} title={i.title} detail={[i.doneAt ? `Aprendido el ${formatDate(i.doneAt)}` : null, i.notes].filter(Boolean).join(" · ") || undefined} disabled={!canCheck} />
                      {canEdit && plan.status === "IN_PROGRESS" && (
                        <div className="flex shrink-0 gap-1 py-1.5">
                          <FormDialog title="Editar tema" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" columns={1} action={savePlanItemAction} hidden={{ id: i.id, planId: plan.id }} defaultValues={{ title: i.title, week: String(i.week), notes: i.notes ?? "" }} fields={itemFields} />
                          <ConfirmAction action={deletePlanItemAction} payload={{ id: i.id }} label="Quitar" variant="ghost" title="Quitar tema" message="Se quitará de la lista de este plan." />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Section>

          <Section title="Material de apoyo" info="Se agrega por puesto en Capacitación → Material de apoyo por puesto." flush>
            {materials.length === 0 ? <p className="px-5 py-4 text-sm text-muted">El puesto aún no tiene material de apoyo.</p> : (
              <ul className="divide-y divide-border">
                {materials.map((m) => {
                  const ver = docs.find((d) => d.id === m.documentId)?.currentVersionId;
                  return (
                    <li key={m.id} className="px-5 py-3">
                      <p className="text-sm font-medium">{m.title} <Badge tone={m.audience === "TRAINER" ? "warning" : "info"}>{label("MaterialAudience", m.audience)}</Badge> <span className="text-xs text-muted">{label("MaterialKind", m.kind)}</span></p>
                      {m.description && <p className="text-xs text-muted">{m.description}</p>}
                      <div className="mt-1 flex flex-wrap gap-3 text-xs">
                        {m.url && <a className="text-brand hover:underline" href={m.url} target="_blank" rel="noreferrer noopener">Abrir enlace ↗</a>}
                        {ver && <a className="text-brand hover:underline" href={`/api/files/${ver}?inline=1`} target="_blank" rel="noreferrer">Ver archivo</a>}
                        {m.procedureId && <Link className="text-brand hover:underline" href={`/procedimientos/${m.procedureId}`}>Ver paso a paso</Link>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Resumen">
            <DetailList items={[
              { label: "Capacita", value: trainer ? fullName(trainer) : "Por definir" },
              { label: "Avance", value: `${pct}%` },
              { label: "Termina", value: plan.status === "IN_PROGRESS" ? (daysLeft >= 0 ? `${formatDate(plan.endDate)} (faltan ${daysLeft} días)` : `${formatDate(plan.endDate)} — ya venció, registre la evaluación`) : formatDate(plan.endDate) },
              { label: "Objetivo", value: plan.goal, full: true },
            ]} />
          </Section>
          <Section title="Evaluación al final de la prueba" info="Al terminar el periodo de prueba decida si la persona se queda, si se extiende la prueba o si no continúa. Escriba por qué.">
            {plan.finalResult ? (
              <div className="space-y-1 text-sm"><p className="font-semibold">{label("TrainingResult", plan.finalResult)}</p><p className="prose-content">{plan.finalNotes}</p><p className="text-xs text-muted">Evaluado el {formatDate(plan.evaluatedAt)}</p></div>
            ) : plan.status !== "IN_PROGRESS" ? <p className="text-sm text-muted">Plan cancelado.</p> : canEdit ? (
              <>
                {plan.finalNotes && <p className="mb-2 text-xs text-muted">Nota de la última extensión: {plan.finalNotes}</p>}
                <FormDialog title="Evaluación al final del periodo de prueba" triggerLabel="Registrar evaluación" triggerIcon="none" columns={1} action={evaluatePlanAction} hidden={{ id: plan.id }} defaultValues={{ finalResult: "PASS" }}
                  description={`Aprendió ${done} de ${plan.items.length} temas (${pct}%).`}
                  fields={[
                    { name: "finalResult", label: "Resultado", type: "select", options: options("TrainingResult"), required: true },
                    { name: "newEndDate", label: "Extender hasta", type: "date", showIf: { field: "finalResult", in: ["EXTEND"] } },
                    { name: "finalNotes", label: "Observaciones", type: "textarea", rows: 5, required: true, placeholder: "Qué hace bien, qué le falta y por qué se tomó esta decisión." },
                  ]} />
              </>
            ) : <p className="text-sm text-muted">Pendiente.</p>}
          </Section>
          {canEdit && <Section title="Historial"><HistoryPanel entityType="TrainingPlan" entityId={plan.id} orgId={ctx.orgId} /></Section>}
        </div>
      </div>
    </div>
  );
}
