import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Badge } from "@/components/ui";
import { Section, StatusBadge, DetailList } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { saveEvaluationScoresAction, acknowledgeEvaluationAction, createSelfEvaluationAction } from "@/app/actions/performance";
import { createTrainingPlanAction } from "@/app/actions/training";
import { pairedEvaluation } from "@/modules/performance/development";
import { TRAINING_EDIT } from "@/modules/training/service";
import { userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { fullName, cn } from "@/lib/utils";
import { SCALE, TRAINING_THRESHOLD, compareEvaluations, scaleName, weakCriteria } from "@/lib/performance";
import type { FieldDef } from "@/components/shared/entity-form";

export default async function EvaluationDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage(["performance:view", "performance:view_own"]);
  const { id } = await params;
  const e = await db.evaluation.findFirst({ where: { id, employee: { organizationId: ctx.orgId } }, include: { employee: true, template: { include: { criteria: { orderBy: { sortOrder: "asc" } } } }, results: true } });
  if (!e) notFound();
  const isSelf = ctx.user.employeeId === e.employeeId;
  const selfEval = e.kind === "SELF";
  const canView = selfEval
    ? isSelf || (e.status !== "DRAFT" && can(ctx, "performance:view", e.employee.branchId))
    : can(ctx, "performance:view", e.employee.branchId) || (isSelf && can(ctx, "performance:view_own") && e.status !== "DRAFT");
  if (!canView) notFound();
  const [umap, pair] = await Promise.all([userNameMap(ctx.orgId), pairedEvaluation(e)]);
  // La pareja solo se muestra si quien mira también podría verla por separado.
  const pairVisible = pair && (pair.kind === "SELF" ? pair.status !== "DRAFT" || isSelf : pair.status !== "DRAFT");
  const canCapture = e.status === "DRAFT" && (selfEval
    ? isSelf && e.evaluatorUserId === ctx.user.id
    : can(ctx, "performance:edit", e.employee.branchId) && (e.evaluatorUserId === ctx.user.id || can(ctx, "performance:approve", e.employee.branchId)));

  const scoreOpts = [{ value: "NA", label: "No aplica" }, ...([1, 2, 3, 4, 5] as const).map((v) => ({ value: String(v), label: `${v} — ${SCALE[v].name}` }))];
  const guideText = (c: (typeof e.template.criteria)[number]) => {
    const g = (c.scaleGuide ?? {}) as Record<string, string>;
    const parts = [c.description, g["1"] && `1: ${g["1"]}`, g["3"] && `3: ${g["3"]}`, g["5"] && `5: ${g["5"]}`].filter(Boolean);
    return parts.length ? parts.join("  ·  ") : undefined;
  };
  const fields: FieldDef[] = [
    ...e.template.criteria.flatMap((c): FieldDef[] => [
      { name: `scores.${c.id}`, label: `${c.isGeneral ? "General" : "Del puesto"} · ${c.name}`, type: "select", options: scoreOpts, emptyLabel: "Sin calificar", info: guideText(c) },
      { name: `comments.${c.id}`, label: "Comentario (opcional)", placeholder: selfEval ? "¿Por qué se pone esta calificación?" : "Un ejemplo de lo que vio" },
    ]),
    { name: "strengths", label: selfEval ? "¿Qué hago bien?" : "Fortalezas", type: "textarea" },
    { name: "improvements", label: selfEval ? "¿En qué quiero mejorar?" : "Áreas de mejora", type: "textarea" },
    ...(selfEval ? [] : [{ name: "improvementPlan", label: "Plan de mejora", type: "textarea" as const, info: "Qué va a hacer la persona, con qué apoyo y para cuándo." }]),
    { name: "submit", label: "Enviar", type: "checkbox", placeholder: "Enviar (ya no podrá modificarse)" },
  ];
  const defaults: Record<string, unknown> = { strengths: e.strengths ?? "", improvements: e.improvements ?? "", improvementPlan: e.improvementPlan ?? "", submit: false };
  for (const c of e.template.criteria) {
    const r = e.results.find((x) => x.criterionId === c.id);
    defaults[`scores.${c.id}`] = r ? r.score.toFixed(0) : "";
    defaults[`comments.${c.id}`] = r?.comment ?? "";
  }

  const manager = selfEval ? pair : e;
  const self = selfEval ? e : pair;
  const comparison = pairVisible && manager && self && manager.results.length && self.results.length
    ? compareEvaluations(e.template.criteria, Object.fromEntries(manager.results.map((r) => [r.criterionId, r.score.toString()])), Object.fromEntries(self.results.map((r) => [r.criterionId, r.score.toString()])))
    : null;
  const low = !selfEval && e.status !== "DRAFT" && e.overallScore !== null && Number(e.overallScore) < TRAINING_THRESHOLD;
  const weak = weakCriteria(e.results.map((r) => ({ name: e.template.criteria.find((c) => c.id === r.criterionId)?.name ?? "", score: r.score.toString() })));
  const canTrain = low && can(ctx, TRAINING_EDIT, e.employee.branchId) && !isSelf;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/desempeno" className="text-sm text-muted hover:text-ink">← Evaluaciones</Link>
          <h2 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">{fullName(e.employee)} · {e.template.name} {selfEval ? <Badge tone="info">Autoevaluación</Badge> : <Badge>Evaluación del jefe</Badge>}</h2>
          <p className="text-sm text-muted">Periodo {formatDate(e.periodStart)} – {formatDate(e.periodEnd)} · {selfEval ? "La llena la propia persona" : `Evaluador: ${umap.get(e.evaluatorUserId)}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge group="EvaluationStatus" value={e.status} />
          {canCapture && <FormDialog wide title={selfEval ? "Mi autoevaluación" : "Capturar evaluación"} description="Califique de 1 a 5. Toque el ⓘ de cada criterio para ver qué significa cada número." triggerLabel={selfEval ? "Llenar mi autoevaluación" : "Capturar / editar"} triggerIcon="edit" action={saveEvaluationScoresAction} hidden={{ id: e.id }} fields={fields} defaultValues={defaults} />}
          {!selfEval && isSelf && !pair && <ConfirmAction action={createSelfEvaluationAction} payload={{ id: e.id }} redirectTo="/desempeno/evaluaciones/" redirectWithId label="Hacer mi autoevaluación" variant="primary" title="Autoevaluación" message="Usted mismo se califica con los mismos criterios. Después se comparan su calificación y la de su jefe para platicarlo." />}
          {!selfEval && isSelf && pair && <Link href={`/desempeno/evaluaciones/${pair.id}`} className="text-sm font-medium text-brand underline">Ver mi autoevaluación</Link>}
          {!selfEval && e.status === "SUBMITTED" && (isSelf || can(ctx, "performance:edit", e.employee.branchId)) && <ConfirmAction action={acknowledgeEvaluationAction} payload={{ id: e.id }} label={isSelf ? "Confirmar que la revisé" : "Registrar revisión con el empleado"} variant="primary" title="Confirmar revisión" message="Se registrará que la evaluación fue revisada con el empleado." />}
        </div>
      </div>

      {canTrain && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning bg-warning-soft p-4">
          <div className="text-sm">
            <p className="font-semibold text-warning">Salió por debajo de {TRAINING_THRESHOLD} («Cumple»). Se sugiere un plan de capacitación.</p>
            {weak.length > 0 && <p className="mt-0.5">Temas a reforzar: {weak.join(", ")}.</p>}
          </div>
          <FormDialog title="Plan de capacitación" triggerLabel="Crear plan de capacitación" action={createTrainingPlanAction} redirectTo="/reclutamiento/capacitacion/" redirectWithId
            hidden={{ employeeId: e.employeeId }}
            fields={[
              { name: "startDate", label: "Inicio", type: "date", required: true },
              { name: "duration", label: "Duración", type: "select", required: true, options: [{ value: "1M", label: "1 mes" }, { value: "2M", label: "2 meses" }, { value: "3M", label: "3 meses" }] },
              { name: "goal", label: "Objetivo", type: "textarea", rows: 3, full: true },
            ]}
            defaultValues={{ startDate: new Date().toISOString().slice(0, 10), duration: "1M", goal: weak.length ? `Reforzar: ${weak.join(", ")}.` : "Mejorar los resultados de la evaluación de desempeño." }} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Resultado" info="Promedio ponderado de los criterios calificados. Las responsabilidades del puesto pesan un poco más que los criterios generales. «No aplica» no cuenta.">
            <p className="text-3xl font-semibold">{e.overallScore ? `${e.overallScore.toFixed(2)} / 5` : "Sin calificar"}</p>
            {e.overallScore && <p className="text-sm font-medium">{scaleName(e.overallScore.toString())}</p>}
            <div className="mt-3 grid gap-2 text-xs text-muted sm:grid-cols-2 lg:grid-cols-5">
              {([1, 2, 3, 4, 5] as const).map((n) => <p key={n}><b className="text-ink">{n} {SCALE[n].name}:</b> {SCALE[n].meaning}</p>)}
            </div>
          </Section>

          {comparison && (
            <Section title="Autoevaluación contra evaluación del jefe" flush info="Si la diferencia es de 2 puntos o más, conviene platicarlo: puede ser que la persona no sepa qué se espera, o que el jefe no haya visto su esfuerzo.">
              <table className="w-full text-sm">
                <thead><tr className="text-xs uppercase text-muted"><th className="px-5 py-2 text-left">Criterio</th><th className="px-3 py-2 text-right">Colaborador</th><th className="px-3 py-2 text-right">Jefe</th><th className="px-5 py-2 text-left">Diferencia</th></tr></thead>
                <tbody>
                  {comparison.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-5 py-2">{c.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.self ?? "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{c.manager ?? "—"}</td>
                      <td className={cn("px-5 py-2", c.talk && "font-medium text-warning")}>{c.diff === null ? "—" : c.diff === 0 ? "Coinciden" : c.talk ? `${c.diff > 0 ? "+" : ""}${c.diff} · platicarlo` : `${c.diff > 0 ? "+" : ""}${c.diff}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          )}

          <Section title="Criterios" flush>
            <ul className="divide-y divide-border">
              {e.template.criteria.map((c) => {
                const r = e.results.find((x) => x.criterionId === c.id);
                return (
                  <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div>
                      <p className="text-sm font-medium"><span className="mr-2 text-xs font-normal text-muted">{c.isGeneral ? "General" : "Del puesto"}</span>{c.name}</p>
                      {r?.comment && <p className="text-xs text-muted">{r.comment}</p>}
                    </div>
                    <span className={cn("text-sm font-semibold", r && Number(r.score) < TRAINING_THRESHOLD && "text-negative")}>{r ? `${r.score.toFixed(0)} · ${scaleName(r.score.toString())}` : <span className="font-normal text-muted">No aplica / sin calificar</span>}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="Retroalimentación">
            <DetailList columns={1} items={[
              { label: selfEval ? "¿Qué hago bien?" : "Fortalezas", value: <span className="prose-content">{e.strengths}</span> },
              { label: selfEval ? "¿En qué quiero mejorar?" : "Áreas de mejora", value: <span className="prose-content">{e.improvements}</span> },
              ...(selfEval ? [] : [{ label: "Plan de mejora", value: <span className="prose-content">{e.improvementPlan}</span> }]),
            ]} />
          </Section>
        </div>
        <div className="space-y-6">
          <Section title="Seguimiento"><DetailList columns={1} items={[{ label: "Enviada", value: formatDateTime(e.submittedAt) }, ...(selfEval ? [] : [{ label: "Revisada con el empleado", value: formatDateTime(e.acknowledgedAt) }])]} /></Section>
          {can(ctx, "performance:view", e.employee.branchId) && <Section title="Historial"><HistoryPanel entityType="Evaluation" entityId={e.id} orgId={ctx.orgId} /></Section>}
        </div>
      </div>
    </div>
  );
}
