import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, StatusBadge, DetailList } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { saveEvaluationScoresAction, acknowledgeEvaluationAction } from "@/app/actions/performance";
import { userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import type { FieldDef } from "@/components/shared/entity-form";

export default async function EvaluationDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage(["performance:view", "performance:view_own"]);
  const { id } = await params;
  const e = await db.evaluation.findFirst({ where: { id, employee: { organizationId: ctx.orgId } }, include: { employee: true, template: { include: { criteria: { orderBy: { sortOrder: "asc" } } } }, results: true } });
  if (!e) notFound();
  const isSelf = ctx.user.employeeId === e.employeeId;
  if (!can(ctx, "performance:view", e.employee.branchId) && !(isSelf && can(ctx, "performance:view_own") && e.status !== "DRAFT")) notFound();
  const umap = await userNameMap(ctx.orgId);
  const canCapture = e.status === "DRAFT" && can(ctx, "performance:edit", e.employee.branchId) && (e.evaluatorUserId === ctx.user.id || can(ctx, "performance:approve", e.employee.branchId));
  const scoreOpts = [{ value: "NA", label: "No aplica" }, ...["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: `${v} — ${["Insuficiente", "Por mejorar", "Cumple", "Supera", "Sobresaliente"][Number(v) - 1]}` }))];
  const fields: FieldDef[] = [
    ...e.template.criteria.flatMap((c): FieldDef[] => [
      { name: `scores.${c.id}`, label: `${c.name} (peso ${c.weight.toString()})`, type: "select", options: scoreOpts, emptyLabel: "Sin calificar", help: c.description ?? undefined },
      { name: `comments.${c.id}`, label: "Comentario" },
    ]),
    { name: "strengths", label: "Fortalezas", type: "textarea" },
    { name: "improvements", label: "Áreas de mejora", type: "textarea" },
    { name: "improvementPlan", label: "Plan de mejora", type: "textarea" },
    { name: "submit", label: "Enviar", type: "checkbox", placeholder: "Enviar evaluación (ya no podrá modificarse)" },
  ];
  const defaults: Record<string, unknown> = { strengths: e.strengths ?? "", improvements: e.improvements ?? "", improvementPlan: e.improvementPlan ?? "", submit: false };
  for (const c of e.template.criteria) {
    const r = e.results.find((x) => x.criterionId === c.id);
    defaults[`scores.${c.id}`] = r ? r.score.toFixed(0) : "";
    defaults[`comments.${c.id}`] = r?.comment ?? "";
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/desempeno" className="text-sm text-muted hover:text-ink">← Evaluaciones</Link>
          <h2 className="mt-1 text-lg font-semibold">{fullName(e.employee)} · {e.template.name}</h2>
          <p className="text-sm text-muted">Periodo {formatDate(e.periodStart)} – {formatDate(e.periodEnd)} · Evaluador: {umap.get(e.evaluatorUserId)}</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge group="EvaluationStatus" value={e.status} />
          {canCapture && <FormDialog wide title="Capturar evaluación" triggerLabel="Capturar / editar" triggerIcon="edit" action={saveEvaluationScoresAction} hidden={{ id: e.id }} fields={fields} defaultValues={defaults} />}
          {e.status === "SUBMITTED" && (isSelf || can(ctx, "performance:edit", e.employee.branchId)) && <ConfirmAction action={acknowledgeEvaluationAction} payload={{ id: e.id }} label={isSelf ? "Confirmar que la revisé" : "Registrar revisión con el empleado"} variant="primary" title="Confirmar revisión" message="Se registrará que la evaluación fue revisada con el empleado." />}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Resultado">
            <p className="text-3xl font-semibold">{e.overallScore ? `${e.overallScore.toFixed(2)} / 5` : "Sin calificar"}</p>
            <p className="text-xs text-muted">Promedio ponderado de los criterios calificados (los marcados como «No aplica» no se consideran).</p>
          </Section>
          <Section title="Criterios" flush>
            <ul className="divide-y divide-border">
              {e.template.criteria.map((c) => {
                const r = e.results.find((x) => x.criterionId === c.id);
                return (
                  <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div><p className="text-sm font-medium">{c.name}</p>{r?.comment && <p className="text-xs text-muted">{r.comment}</p>}</div>
                    <span className="text-sm font-semibold">{r ? `${r.score.toFixed(0)} / 5` : <span className="text-muted">No aplica / sin calificar</span>}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="Retroalimentación">
            <DetailList columns={1} items={[{ label: "Fortalezas", value: <span className="prose-content">{e.strengths}</span> }, { label: "Áreas de mejora", value: <span className="prose-content">{e.improvements}</span> }, { label: "Plan de mejora", value: <span className="prose-content">{e.improvementPlan}</span> }]} />
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Seguimiento"><DetailList columns={1} items={[{ label: "Enviada", value: formatDateTime(e.submittedAt) }, { label: "Revisada con el empleado", value: formatDateTime(e.acknowledgedAt) }]} /></Section>
          {can(ctx, "performance:view", e.employee.branchId) && <Section title="Historial"><HistoryPanel entityType="Evaluation" entityId={e.id} orgId={ctx.orgId} /></Section>}
        </div>
      </div>
    </div>
  );
}
