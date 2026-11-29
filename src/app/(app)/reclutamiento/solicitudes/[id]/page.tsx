import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction, ActionButton } from "@/components/shared/dialogs";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { CopyField } from "@/components/shared/copy-field";
import { Badge } from "@/components/ui";
import {
  changeApplicationStatusAction, saveScreeningAction, sendQuestionnaireAction, saveInterviewAction, recordInterviewResultAction, saveReferenceAction, hireApplicantAction,
} from "@/app/actions/recruitment";
import { INTERVIEW_CRITERIA } from "@/modules/recruitment/schemas";
import { branchNameMap, userOptions, userNameMap, departmentOptions, positionOptions } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { TRANSITIONS, DECISION_STATUSES, scoreByCriterion, scoreQuestionnaire, type AppStatus } from "@/lib/recruitment";
import { formatDate, formatDateTime, toDateTimeInput } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label, options, tone } from "@/lib/labels";

export default async function ApplicationDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("recruitment:view");
  const { id } = await params;
  const a = await db.application.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: {
      vacancy: true, employee: { select: { id: true } }, events: { orderBy: { createdAt: "desc" } }, references: { orderBy: { createdAt: "asc" } },
      interviews: { orderBy: { scheduledAt: "desc" }, include: { scores: true } },
      responses: { orderBy: { submittedAt: "desc" }, take: 1, include: { answers: true, questionnaire: { include: { questions: { orderBy: { sortOrder: "asc" }, include: { options: true } } } } } },
    },
  });
  if (!a || !can(ctx, "recruitment:view", a.vacancy.branchId)) notFound();
  const [bmap, uopts, umap, dopts, popts, tz] = await Promise.all([branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), getSetting(ctx.orgId, "general.timezone", a.vacancy.branchId)]);
  const b = a.vacancy.branchId;
  const canEdit = can(ctx, "recruitment:edit", b);
  const canDecide = can(ctx, "recruitment:approve", b);
  const closed = ["REJECTED", "HIRED", "CANCELLED"].includes(a.status);
  const next = TRANSITIONS[a.status as AppStatus].filter((s) => (DECISION_STATUSES.includes(s) ? canDecide : canEdit));
  const resp = a.responses[0];
  const byCrit = resp ? scoreByCriterion(
    resp.questionnaire.questions.map((q) => ({ ...q, weight: q.weight.toString(), options: q.options.map((o) => ({ id: o.id, score: o.score.toString() })) })),
    scoreQuestionnaire(resp.questionnaire.questions.map((q) => ({ ...q, weight: q.weight.toString(), options: q.options.map((o) => ({ id: o.id, score: o.score.toString() })) })), resp.answers.map((x) => ({ questionId: x.questionId, optionId: x.optionId, textAnswer: x.textAnswer }))),
  ) : [];
  const refFields = [
    { name: "name", label: "Nombre", required: true }, { name: "company", label: "Empresa" }, { name: "relationship", label: "Relación laboral" },
    { name: "phone", label: "Teléfono", type: "tel" as const }, { name: "email", label: "Correo", type: "email" as const },
    { name: "result", label: "Resultado de la verificación", type: "select" as const, options: options("ReferenceResult"), required: true },
    { name: "notes", label: "Notas", type: "textarea" as const },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/reclutamiento/solicitudes" className="text-sm text-muted hover:text-ink">← Solicitudes</Link>
          <h2 className="mt-1 text-lg font-semibold">{a.firstName} {a.lastName}</h2>
          <p className="text-sm text-muted"><Link className="hover:text-brand" href={`/reclutamiento/vacantes/${a.vacancyId}`}>{a.vacancy.title}</Link> · {bmap.get(b)} · recibida {formatDate(a.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge group="ApplicationStatus" value={a.status} />
          {next.filter((s) => s !== "QUESTIONNAIRE_PENDING" && s !== "INTERVIEW_SCHEDULED").map((s) => (
            <ConfirmAction key={s} action={changeApplicationStatusAction} payload={{ id: a.id, status: s }} label={`→ ${label("ApplicationStatus", s)}`}
              variant={s === "REJECTED" || s === "CANCELLED" ? "ghost" : s === "SELECTED" ? "primary" : "secondary"}
              title={`Cambiar a «${label("ApplicationStatus", s)}»`} message={s === "SELECTED" ? "Decisión de selección registrada por usted. El puntaje del cuestionario es solo un insumo de apoyo." : "El cambio queda registrado en el historial del proceso."}
              reason reasonRequired={s === "REJECTED"} reasonLabel={s === "REJECTED" ? "Motivo del rechazo (uso interno)" : "Comentario"} />
          ))}
          {a.status === "SELECTED" && can(ctx, "recruitment:hire", b) && can(ctx, "hr:create", b) && !a.employee && (
            <FormDialog title="Registrar contratación" description="Se creará el expediente del empleado con los datos de la solicitud, sin recapturar." triggerLabel="Contratar" triggerIcon="none" action={hireApplicantAction}
              hidden={{ applicationId: a.id }} successMessage="Contratación registrada. Expediente creado." redirectTo="/rh"
              defaultValues={{ hireDate: new Date().toISOString().slice(0, 10), employmentType: a.vacancy.employmentType, positionId: a.vacancy.positionId ?? "", departmentId: a.vacancy.departmentId ?? "" }}
              fields={[
                { name: "hireDate", label: "Fecha de ingreso", type: "date", required: true },
                { name: "employmentType", label: "Tipo de relación laboral", type: "select", options: options("EmploymentType"), required: true },
                { name: "positionId", label: "Puesto", type: "select", options: popts, emptyLabel: "—" },
                { name: "departmentId", label: "Departamento", type: "select", options: dopts, emptyLabel: "—" },
                ...(can(ctx, "hr:edit_compensation", b) ? [{ name: "salary", label: "Salario", type: "money" as const }, { name: "payPeriod", label: "Periodicidad", type: "select" as const, options: options("PayPeriod"), emptyLabel: "—" }] : []),
              ]} />
          )}
          {a.employee && <Link href={`/rh/empleados/${a.employee.id}`} className="text-sm text-brand hover:underline">Ver expediente del empleado →</Link>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Datos del candidato">
            <DetailList items={[
              { label: "Correo", value: a.email }, { label: "Teléfono", value: a.phone }, { label: "Ciudad", value: a.city },
              { label: "Pretensión económica", value: a.expectedSalary ? formatMXN(a.expectedSalary) : null },
              { label: "Experiencia", value: <span className="prose-content">{a.experience}</span>, full: true },
              { label: "Formación", value: <span className="prose-content">{a.education}</span>, full: true },
              { label: "Disponibilidad", value: a.availability, full: true },
              { label: "Motivación", value: <span className="prose-content">{a.coverLetter}</span>, full: true },
              { label: "Consentimiento de privacidad", value: `Versión ${a.privacyNoticeVersion} · ${formatDateTime(a.consentAt, tz)}`, full: true },
            ]} />
          </Section>

          <Section title="Primer filtro" actions={canEdit && !closed ? <FormDialog title="Notas de primer filtro" triggerLabel="Editar notas" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" columns={1} action={saveScreeningAction} hidden={{ id: a.id }} defaultValues={{ screeningNotes: a.screeningNotes ?? "" }} fields={[{ name: "screeningNotes", label: "Notas", type: "textarea", rows: 6 }]} /> : null}>
            <p className="prose-content">{a.screeningNotes || <span className="text-muted">Sin notas.</span>}</p>
          </Section>

          <Section title="Cuestionario de evaluación" description="Apoyo para la evaluación; no diagnostica personalidad ni decide por sí mismo."
            actions={canEdit && !closed && !resp ? <ActionButton action={sendQuestionnaireAction} payload={{ id: a.id }} label={a.questionnaireToken ? "Regenerar enlace" : "Generar enlace del cuestionario"} successMessage="Enlace generado." /> : null}>
            {resp ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-3xl font-semibold">{resp.percentage.toFixed(1)}%</p>
                  <p className="text-sm text-muted">{resp.totalScore.toFixed(2)} de {resp.maxScore.toFixed(2)} puntos · {resp.questionnaire.name} · {formatDateTime(resp.submittedAt, tz)}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {byCrit.map((c) => (
                    <div key={c.criterion} className="rounded-md border border-border p-2">
                      <div className="flex justify-between text-sm"><span>{c.criterion}</span><span className="font-medium">{c.pct ? `${c.pct.toFixed(0)}%` : "—"}</span></div>
                      <div className="mt-1 h-1.5 rounded bg-canvas"><div className="h-1.5 rounded bg-brand" style={{ width: `${c.pct ? Number(c.pct.toFixed(0)) : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium">Ver respuestas</summary>
                  <ol className="mt-2 space-y-2">
                    {resp.questionnaire.questions.map((q, i) => {
                      const ans = resp.answers.find((x) => x.questionId === q.id);
                      const opt = q.options.find((o) => o.id === ans?.optionId);
                      return <li key={q.id}><span className="text-muted">{i + 1}. {q.text}</span><br />{opt ? `${opt.label} (${ans?.score?.toString() ?? 0} pts)` : ans?.textAnswer ?? "Sin respuesta"}</li>;
                    })}
                  </ol>
                </details>
              </div>
            ) : a.questionnaireToken ? (
              <div className="space-y-2">
                <p className="text-sm text-muted">Comparta este enlace privado con el candidato (el envío automático por correo está pendiente de configurar). Es de un solo uso.</p>
                <CopyField value={`${process.env.APP_URL ?? ""}/cuestionario/${a.questionnaireToken}`} />
              </div>
            ) : <p className="text-sm text-muted">Aún no se ha enviado el cuestionario.</p>}
          </Section>

          <Section title="Entrevistas" flush
            actions={canEdit && !closed ? (
              <FormDialog title="Programar entrevista" triggerLabel="Programar" triggerSize="sm" action={saveInterviewAction} hidden={{ applicationId: a.id }} defaultValues={{ durationMinutes: "45", interviewerUserId: ctx.user.id }}
                fields={[
                  { name: "scheduledAt", label: "Fecha y hora", type: "datetime", required: true }, { name: "durationMinutes", label: "Duración (min)", type: "number", min: 10, required: true },
                  { name: "location", label: "Lugar o medio" }, { name: "interviewerUserId", label: "Entrevistador", type: "select", options: uopts },
                  { name: "guide", label: "Guía de entrevista", type: "textarea", rows: 5, placeholder: "Preguntas y temas a cubrir, relacionados con el puesto" },
                ]} />
            ) : null}>
            {a.interviews.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin entrevistas.</p> : (
              <ul className="divide-y divide-border">
                {a.interviews.map((iv) => (
                  <li key={iv.id} className="space-y-2 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">{formatDateTime(iv.scheduledAt, tz)} · {iv.durationMinutes} min · {iv.location ?? "—"}</p>
                      <div className="flex items-center gap-2">
                        <StatusBadge group="InterviewStatus" value={iv.status} />
                        {canEdit && iv.status === "SCHEDULED" && (
                          <>
                            <FormDialog title="Reprogramar entrevista" triggerLabel="Reprogramar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveInterviewAction} hidden={{ id: iv.id, applicationId: a.id }}
                              defaultValues={{ scheduledAt: toDateTimeInput(iv.scheduledAt, tz), durationMinutes: String(iv.durationMinutes), location: iv.location ?? "", interviewerUserId: iv.interviewerUserId ?? "", guide: iv.guide ?? "" }}
                              fields={[{ name: "scheduledAt", label: "Fecha y hora", type: "datetime", required: true }, { name: "durationMinutes", label: "Duración (min)", type: "number", required: true }, { name: "location", label: "Lugar" }, { name: "interviewerUserId", label: "Entrevistador", type: "select", options: uopts }, { name: "guide", label: "Guía", type: "textarea" }]} />
                            <FormDialog wide title="Registrar resultado de la entrevista" triggerLabel="Registrar resultado" triggerIcon="none" triggerSize="sm" action={recordInterviewResultAction} hidden={{ id: iv.id }} defaultValues={{ status: "COMPLETED" }}
                              fields={[
                                { name: "status", label: "Resultado", type: "select", required: true, options: options("InterviewStatus", ["COMPLETED", "NO_SHOW", "CANCELLED"]) },
                                { name: "recommendation", label: "Recomendación", type: "select", options: options("Recommendation"), emptyLabel: "—" },
                                ...INTERVIEW_CRITERIA.map((c, i) => ({ name: `score${i}`, label: `${c} (1-5)`, type: "select" as const, options: ["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v })), emptyLabel: "No evaluado", showIf: { field: "status", in: ["COMPLETED"] } })),
                                { name: "notes", label: "Observaciones", type: "textarea", rows: 5 },
                              ]} />
                          </>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted">Entrevistador: {iv.interviewerUserId ? umap.get(iv.interviewerUserId) : "—"}{iv.overallScore ? ` · Promedio ${iv.overallScore.toFixed(2)}/5` : ""}{iv.recommendation ? ` · ${label("Recommendation", iv.recommendation)}` : ""}</p>
                    {iv.scores.length > 0 && <p className="text-xs">{iv.scores.map((s) => `${s.criterion}: ${s.score}`).join(" · ")}</p>}
                    {iv.guide && <details className="text-xs"><summary className="cursor-pointer text-muted">Guía</summary><p className="prose-content mt-1">{iv.guide}</p></details>}
                    {iv.notes && <p className="prose-content text-sm">{iv.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Referencias laborales" flush actions={canEdit && !closed ? <FormDialog title="Agregar referencia" triggerLabel="Agregar" triggerSize="sm" action={saveReferenceAction} hidden={{ applicationId: a.id }} defaultValues={{ result: "PENDING" }} fields={refFields} /> : null}>
            {a.references.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Sin referencias registradas.</p> : (
              <ul className="divide-y divide-border">
                {a.references.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div className="text-sm">
                      <p className="font-medium">{r.name} {r.company ? `· ${r.company}` : ""}</p>
                      <p className="text-xs text-muted">{r.relationship ?? ""} {r.phone ?? ""} {r.email ?? ""}{r.verifiedAt ? ` · verificada ${formatDate(r.verifiedAt)} por ${r.verifiedById ? umap.get(r.verifiedById) : ""}` : ""}</p>
                      {r.notes && <p className="mt-1">{r.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={tone("ReferenceResult", r.result)}>{label("ReferenceResult", r.result)}</Badge>
                      {canEdit && !closed && <FormDialog title="Verificar referencia" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveReferenceAction} hidden={{ id: r.id, applicationId: a.id }}
                        defaultValues={{ name: r.name, company: r.company ?? "", relationship: r.relationship ?? "", phone: r.phone ?? "", email: r.email ?? "", result: r.result, notes: r.notes ?? "" }} fields={refFields} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Application" entityId={a.id} />
        </div>
        <div className="space-y-6">
          {a.decisionNotes && <Section title="Decisión"><p className="text-sm">{a.decisionNotes}</p></Section>}
          <Section title="Historial del proceso">
            {a.events.length === 0 ? <EmptyState title="Sin eventos" /> : (
              <ol className="relative space-y-4 border-l border-border pl-5">
                {a.events.map((ev) => (
                  <li key={ev.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand" />
                    <p className="text-sm">{ev.fromStatus ? `${label("ApplicationStatus", ev.fromStatus)} → ` : ""}<strong>{label("ApplicationStatus", ev.toStatus)}</strong></p>
                    <p className="text-xs text-muted">{formatDateTime(ev.createdAt, tz)} · {ev.userId ? umap.get(ev.userId) : "Candidato / sistema"}</p>
                    {ev.note && <p className="text-xs">{ev.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
