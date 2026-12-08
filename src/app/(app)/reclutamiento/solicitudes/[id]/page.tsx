import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction, ActionButton } from "@/components/shared/dialogs";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { CopyField } from "@/components/shared/copy-field";
import { InfoTip } from "@/components/shared/info-tip";
import { Badge } from "@/components/ui";
import {
  changeApplicationStatusAction, sendQuestionnaireAction, saveInterviewAction, recordInterviewResultAction, saveReferenceAction, hireApplicantAction,
  screeningDecisionAction, formResultAction, thankCandidateAction, saveTrialAction, selectCandidateAction,
} from "@/app/actions/recruitment";
import { INTERVIEW_CRITERIA } from "@/modules/recruitment/schemas";
import { branchNameMap, userOptions, userNameMap, departmentOptions, positionOptions } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { scoreByCriterion, scoreQuestionnaire, candidateStep, verifiedReferences, MIN_REFERENCES, RECRUITMENT_STEPS } from "@/lib/recruitment";
import { formatDate, formatDateTime, toDateTimeInput } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label, options, tone } from "@/lib/labels";
import { cn } from "@/lib/utils";

const INTERVIEW_GUIDE = `1. Empiece puntual y preséntese.
2. Venda el ADN de El Puente: quiénes somos, nuestros valores y por qué es un buen lugar para trabajar.
3. Explique el puesto, el horario y el sueldo.
4. Preguntas: ¿Por qué quiere trabajar aquí? Cuénteme de su último trabajo. ¿Qué haría si un cliente se molesta? ¿Qué horario puede cubrir?
5. Resuelva sus dudas y dígale cuándo le avisará.`;

/** Enlace de WhatsApp con un mensaje listo (10 dígitos → México). */
function whatsapp(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const num = digits.length === 10 ? `52${digits}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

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
  const b = a.vacancy.branchId;
  const [bmap, uopts, umap, dopts, popts, tz, questionnaires, plan] = await Promise.all([
    branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), getSetting(ctx.orgId, "general.timezone", b),
    db.questionnaire.findMany({ where: { organizationId: ctx.orgId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, formUrl: true, positionId: true } }),
    a.employee ? db.trainingPlan.findFirst({ where: { applicationId: a.id }, select: { id: true } }) : null,
  ]);
  const canEdit = can(ctx, "recruitment:edit", b);
  const canDecide = can(ctx, "recruitment:approve", b);
  const closed = ["REJECTED", "HIRED", "CANCELLED"].includes(a.status);
  const step = candidateStep(a);
  const refsOk = verifiedReferences(a.references);
  const formQ = questionnaires.find((q) => q.id === a.formQuestionnaireId) ?? questionnaires.find((q) => q.positionId && q.positionId === a.vacancy.positionId) ?? questionnaires.find((q) => q.formUrl);
  const resp = a.responses[0];
  const scoringQs = resp ? resp.questionnaire.questions.map((q) => ({ ...q, weight: q.weight.toString(), options: q.options.map((o) => ({ id: o.id, score: o.score.toString() })) })) : [];
  const byCrit = resp ? scoreByCriterion(scoringQs, scoreQuestionnaire(scoringQs, resp.answers.map((x) => ({ questionId: x.questionId, optionId: x.optionId, textAnswer: x.textAnswer })))) : [];
  const deptOpts = dopts.filter((d) => d.scope == null || d.scope === b);
  const posOpts = popts.filter((p) => p.scope == null || p.scope === b);
  const refFields = [
    { name: "name", label: "Nombre", required: true }, { name: "company", label: "Empresa o negocio" }, { name: "relationship", label: "¿Qué era del candidato?", placeholder: "P. ej. Su jefe directo" },
    { name: "phone", label: "Teléfono", type: "tel" as const }, { name: "email", label: "Correo", type: "email" as const },
    { name: "result", label: "Resultado de la llamada", type: "select" as const, options: options("ReferenceResult"), required: true, info: "Solo cuentan para el paso 6 las referencias «Positiva» o «Neutral» (sí se pudo hablar con la persona)." },
    { name: "notes", label: "¿Qué le dijeron?", type: "textarea" as const, placeholder: "Puntualidad, honestidad, por qué dejó el trabajo, ¿lo volvería a contratar?" },
  ];
  const first = a.firstName.split(" ")[0];
  const thankText = `Hola ${first}, gracias por tu interés en la vacante de ${a.vacancy.title} en El Puente y por el tiempo que nos diste. En esta ocasión elegimos a otra persona, pero guardaremos tus datos para futuras oportunidades. ¡Te deseamos mucho éxito!`;
  const formText = formQ?.formUrl ? `Hola ${first}, gracias por tu solicitud para ${a.vacancy.title} en El Puente. El siguiente paso es contestar este cuestionario corto: ${formQ.formUrl}` : "";
  const StepHead = ({ n, children }: { n: number; children?: React.ReactNode }) => {
    const s = RECRUITMENT_STEPS[n - 1]!;
    const isNow = step === n;
    const passed = step !== "OUT" && typeof step === "number" && step > n;
    return (
      <span className="flex items-center gap-2">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white", passed ? "bg-positive" : isNow ? "bg-brand" : "bg-gray-400")}>{passed ? "✓" : n}</span>
        {s.title}{isNow && <Badge tone="warning">Paso actual</Badge>}{children}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/reclutamiento/solicitudes?vacante=${a.vacancyId}`} className="text-sm text-muted hover:text-ink">← Solicitudes</Link>
          <h2 className="mt-1 text-lg font-semibold">{a.firstName} {a.lastName}</h2>
          <p className="text-sm text-muted"><Link className="hover:text-brand" href={`/reclutamiento/pasos?vacante=${a.vacancyId}`}>{a.vacancy.title}</Link> · {bmap.get(b)} · {label("ApplicationSource", a.source)} · recibida {formatDate(a.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge group="ApplicationStatus" value={a.status} />
          {canDecide && !closed && a.status !== "SELECTED" && (
            <ConfirmAction action={changeApplicationStatusAction} payload={{ id: a.id, status: "REJECTED" }} label="Descartar" variant="ghost" title="Descartar candidato" message="El candidato deja el proceso. El motivo queda en el historial interno." reason reasonRequired reasonLabel="Motivo (uso interno)" />
          )}
          {a.employee && <Link href={`/rh/empleados/${a.employee.id}`} className="text-sm text-brand hover:underline">Ver expediente →</Link>}
          {plan && <Link href={`/reclutamiento/capacitacion/${plan.id}`} className="text-sm text-brand hover:underline">Ver plan de capacitación →</Link>}
        </div>
      </div>

      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-7" aria-label="Pasos del candidato">
        {RECRUITMENT_STEPS.filter((s) => s.n >= 4 && s.n <= 10).map((s) => {
          const passed = typeof step === "number" && step > s.n;
          return (
            <li key={s.n}><a href={`#paso-${s.n}`} className={cn("block rounded-md border px-2 py-2 text-center text-xs", step === s.n ? "border-brand bg-brand-50 font-semibold text-brand" : passed ? "border-positive bg-positive-soft text-positive" : "border-border bg-white text-muted")}>
              <span className="block text-sm font-semibold">{passed ? "✓" : s.n}</span>{s.short}
            </a></li>
          );
        })}
      </ol>
      {step === "OUT" && <div className="rounded-md border border-border bg-canvas px-4 py-2 text-sm">Este candidato ya no sigue en el proceso{a.decisionNotes ? `: ${a.decisionNotes}` : "."}{a.thankedAt ? ` Se le agradeció el ${formatDate(a.thankedAt)}.` : ""}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Datos del candidato">
            <DetailList items={[
              { label: "Teléfono", value: a.phone }, { label: "Correo", value: a.email || null }, { label: "Ciudad", value: a.city },
              { label: "Sueldo que pide", value: a.expectedSalary ? formatMXN(a.expectedSalary) : null },
              { label: "Experiencia", value: <span className="prose-content">{a.experience}</span>, full: true },
              { label: "Escolaridad", value: <span className="prose-content">{a.education}</span>, full: true },
              { label: "Disponibilidad", value: a.availability, full: true },
              { label: "¿Por qué quiere el trabajo?", value: <span className="prose-content">{a.coverLetter}</span>, full: true },
              { label: "Aviso de privacidad", value: `Aceptado (versión ${a.privacyNoticeVersion}) el ${formatDateTime(a.consentAt, tz)}`, full: true },
            ]} />
          </Section>

          {/* ---------------- Paso 4 */}
          <Section id="paso-4" className="scroll-mt-20" title={<StepHead n={4} />}>
            {a.vacancy.candidateProfile ? (
              <div className="mb-3 rounded-md bg-canvas p-3 text-sm"><p className="mb-1 text-xs font-semibold uppercase text-muted">Perfil ideal (paso 2) — compárelo con sus datos</p><p className="whitespace-pre-line">{a.vacancy.candidateProfile}</p></div>
            ) : <p className="mb-3 text-xs text-muted">Sugerencia: llene el perfil ideal (paso 2) para comparar a cada candidato. <Link className="text-brand hover:underline" href={`/reclutamiento/pasos?vacante=${a.vacancyId}#paso-2`}>Ir al paso 2</Link></p>}
            {a.screeningPassed != null ? (
              <p className="text-sm"><Badge tone={a.screeningPassed ? "positive" : "negative"}>{a.screeningPassed ? "Pasa el filtro" : "No pasa el filtro"}</Badge> {a.screeningNotes && <span className="ml-1 text-muted">{a.screeningNotes}</span>}</p>
            ) : <p className="text-sm text-muted">Sin revisar.</p>}
            {canEdit && !closed && a.formResult == null && (
              <div className="mt-3 flex flex-wrap gap-2">
                <FormDialog title="Pasa el primer filtro" triggerLabel="Pasa" triggerIcon="none" triggerSize="sm" columns={1} action={screeningDecisionAction} hidden={{ id: a.id, passed: "yes" }} defaultValues={{ screeningNotes: a.screeningNotes ?? "" }}
                  fields={[{ name: "screeningNotes", label: "Notas (opcional)", type: "textarea", rows: 3, placeholder: "Qué le gustó del perfil." }]} />
                {canDecide && <FormDialog title="No pasa el primer filtro" triggerLabel="No pasa" triggerIcon="none" triggerVariant="secondary" triggerSize="sm" columns={1} action={screeningDecisionAction} hidden={{ id: a.id, passed: "no" }}
                  description="El candidato quedará descartado. El motivo es solo para uso interno."
                  fields={[{ name: "screeningNotes", label: "¿Por qué no pasa?", type: "textarea", rows: 3, required: true, placeholder: "Use motivos del trabajo (horario, experiencia), nunca de sexo, edad o apariencia." }]} />}
              </div>
            )}
          </Section>

          {/* ---------------- Paso 5 */}
          <Section id="paso-5" className="scroll-mt-20" title={<StepHead n={5}><InfoTip text="Cuestionario exprés en Google Forms: preguntas abiertas que el candidato contesta desde su celular. Usted revisa las respuestas y marca si cumple o no." /></StepHead>}>
            {a.formResult ? (
              <p className="text-sm"><Badge tone={tone("FormResult", a.formResult)}>{label("FormResult", a.formResult)}</Badge> <span className="ml-1 text-muted">{questionnaires.find((q) => q.id === a.formQuestionnaireId)?.name ?? ""} {a.formReviewedAt ? `· revisado ${formatDate(a.formReviewedAt)}` : ""}</span>{a.formNotes && <span className="mt-1 block">{a.formNotes}</span>}</p>
            ) : a.screeningPassed !== true ? <p className="text-sm text-muted">Primero registre el resultado del paso 4.</p> : (
              <div className="space-y-2 text-sm">
                {formQ?.formUrl ? (
                  <>
                    <p>Envíele el cuestionario <strong>{formQ.name}</strong>:</p>
                    <CopyField value={formQ.formUrl} />
                    <a className="inline-block text-brand hover:underline" href={whatsapp(a.phone, formText)} target="_blank" rel="noreferrer noopener">Enviar por WhatsApp con mensaje listo ↗</a>
                  </>
                ) : <p className="rounded-md bg-warning-soft px-3 py-2 text-warning">No hay ningún cuestionario con enlace de Google Forms. Agréguelo en Más opciones → <Link className="underline" href="/reclutamiento/cuestionarios">Cuestionarios</Link>.</p>}
              </div>
            )}
            {canEdit && !closed && a.screeningPassed === true && (
              <div className="mt-3">
                <FormDialog title="Resultado del cuestionario exprés" triggerLabel={a.formResult ? "Cambiar resultado" : "Registrar resultado"} triggerIcon="none" triggerSize="sm" triggerVariant={a.formResult ? "secondary" : "primary"} columns={1} action={formResultAction} hidden={{ id: a.id }}
                  defaultValues={{ formQuestionnaireId: a.formQuestionnaireId ?? formQ?.id ?? "", formResult: a.formResult ?? "PASS", formNotes: a.formNotes ?? "" }}
                  fields={[
                    { name: "formQuestionnaireId", label: "Cuestionario enviado", type: "select", options: questionnaires.map((q) => ({ value: q.id, label: q.name })), emptyLabel: "—" },
                    { name: "formResult", label: "¿Cumple?", type: "select", options: options("FormResult"), required: true, info: "«No cumple» descarta al candidato (requiere permiso de decisión)." },
                    { name: "formNotes", label: "Notas de las respuestas", type: "textarea", rows: 4, placeholder: "Lo más importante de lo que contestó." },
                  ]} />
              </div>
            )}
            {(resp || a.questionnaireToken || (canEdit && !closed)) && (
              <details className="mt-4 rounded-md border border-border p-3 text-sm">
                <summary className="cursor-pointer font-medium">Cuestionario con puntaje dentro del sistema (opcional)</summary>
                <div className="mt-3 space-y-3">
                  {resp ? (
                    <>
                      <p><span className="text-2xl font-semibold">{resp.percentage.toFixed(1)}%</span> <span className="text-muted">{resp.questionnaire.name} · {formatDateTime(resp.submittedAt, tz)}</span></p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {byCrit.map((c) => (
                          <div key={c.criterion} className="rounded-md border border-border p-2">
                            <div className="flex justify-between"><span>{c.criterion}</span><span className="font-medium">{c.pct ? `${c.pct.toFixed(0)}%` : "—"}</span></div>
                            <div className="mt-1 h-1.5 rounded bg-canvas"><div className="h-1.5 rounded bg-brand" style={{ width: `${c.pct ? Number(c.pct.toFixed(0)) : 0}%` }} /></div>
                          </div>
                        ))}
                      </div>
                      <ol className="space-y-2">
                        {resp.questionnaire.questions.map((q, i) => {
                          const ans = resp.answers.find((x) => x.questionId === q.id);
                          const opt = q.options.find((o) => o.id === ans?.optionId);
                          return <li key={q.id}><span className="text-muted">{i + 1}. {q.text}</span><br />{opt ? `${opt.label} (${ans?.score?.toString() ?? 0} pts)` : ans?.textAnswer ?? "Sin respuesta"}</li>;
                        })}
                      </ol>
                    </>
                  ) : a.questionnaireToken ? (
                    <><p className="text-muted">Enlace privado de un solo uso para el candidato:</p><CopyField value={`${process.env.APP_URL ?? ""}/cuestionario/${a.questionnaireToken}`} /></>
                  ) : <p className="text-muted">Genere un enlace si prefiere que conteste el cuestionario con puntaje automático.</p>}
                  {canEdit && !closed && !resp && <ActionButton action={sendQuestionnaireAction} payload={{ id: a.id }} label={a.questionnaireToken ? "Regenerar enlace" : "Generar enlace"} successMessage="Enlace generado." />}
                </div>
              </details>
            )}
          </Section>

          {/* ---------------- Paso 6 */}
          <Section id="paso-6" flush className="scroll-mt-20" title={<StepHead n={6}><span className={cn("text-sm font-normal", refsOk >= MIN_REFERENCES ? "text-positive" : "text-muted")}>{refsOk} de {MIN_REFERENCES} verificadas</span></StepHead>} actions={canEdit && !closed ? <FormDialog title="Agregar referencia" triggerLabel="Agregar referencia" triggerSize="sm" action={saveReferenceAction} hidden={{ applicationId: a.id }} defaultValues={{ result: "PENDING" }} fields={refFields} /> : null}>
            {a.references.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Pida al candidato al menos {MIN_REFERENCES} referencias de trabajos anteriores y anote aquí lo que le dijeron.</p> : (
              <ul className="divide-y divide-border">
                {a.references.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
                    <div className="text-sm">
                      <p className="font-medium">{r.name} {r.company ? `· ${r.company}` : ""}</p>
                      <p className="text-xs text-muted">{[r.relationship, r.phone, r.email].filter(Boolean).join(" · ")}{r.verifiedAt ? ` · verificada ${formatDate(r.verifiedAt)}${r.verifiedById ? ` por ${umap.get(r.verifiedById)}` : ""}` : ""}</p>
                      {r.notes && <p className="mt-1">{r.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={tone("ReferenceResult", r.result)}>{label("ReferenceResult", r.result)}</Badge>
                      {canEdit && !closed && <FormDialog title="Referencia" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveReferenceAction} hidden={{ id: r.id, applicationId: a.id }}
                        defaultValues={{ name: r.name, company: r.company ?? "", relationship: r.relationship ?? "", phone: r.phone ?? "", email: r.email ?? "", result: r.result, notes: r.notes ?? "" }} fields={refFields} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* ---------------- Paso 7 */}
          <Section id="paso-7" flush className="scroll-mt-20" title={<StepHead n={7} />}
            actions={canEdit && !closed ? (
              <FormDialog wide title="Programar entrevista" triggerLabel="Programar entrevista" triggerSize="sm" action={saveInterviewAction} hidden={{ applicationId: a.id }} defaultValues={{ durationMinutes: "45", interviewerUserId: ctx.user.id, guide: INTERVIEW_GUIDE }}
                fields={[
                  { name: "scheduledAt", label: "Fecha y hora", type: "datetime", required: true }, { name: "durationMinutes", label: "Duración (minutos)", type: "number", min: 10, required: true },
                  { name: "location", label: "Lugar", placeholder: "P. ej. Oficina de la sucursal" }, { name: "interviewerUserId", label: "Entrevistador", type: "select", options: uopts },
                  { name: "guide", label: "Guía de la entrevista", type: "textarea", rows: 7, full: true, info: "Ya viene la guía del método: puntualidad, vender el ADN del negocio y después las preguntas. Ajústela al puesto." },
                ]} />
            ) : null}>
            <p className="border-b border-border px-5 py-2 text-xs text-muted">Empiece puntual · primero venda el ADN de El Puente · después pregunte y califique del 1 al 5.</p>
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
                            <FormDialog wide title="Resultado de la entrevista" triggerLabel="Registrar resultado" triggerIcon="none" triggerSize="sm" action={recordInterviewResultAction} hidden={{ id: iv.id }} defaultValues={{ status: "COMPLETED" }}
                              fields={[
                                { name: "status", label: "¿Se hizo la entrevista?", type: "select", required: true, options: options("InterviewStatus", ["COMPLETED", "NO_SHOW", "CANCELLED"]) },
                                { name: "recommendation", label: "Su recomendación", type: "select", options: options("Recommendation"), emptyLabel: "—" },
                                ...INTERVIEW_CRITERIA.map((c, i) => ({ name: `score${i}`, label: `${c} (1 = muy bajo, 5 = excelente)`, type: "select" as const, options: ["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v })), emptyLabel: "No evaluado", showIf: { field: "status", in: ["COMPLETED"] } })),
                                { name: "notes", label: "Observaciones", type: "textarea", rows: 5, full: true },
                              ]} />
                          </>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted">Entrevistador: {iv.interviewerUserId ? umap.get(iv.interviewerUserId) : "—"}{iv.overallScore ? ` · Promedio ${iv.overallScore.toFixed(2)} de 5` : ""}{iv.recommendation ? ` · ${label("Recommendation", iv.recommendation)}` : ""}</p>
                    {iv.scores.length > 0 && <p className="text-xs">{iv.scores.map((s) => `${s.criterion}: ${s.score}`).join(" · ")}</p>}
                    {iv.guide && <details className="text-xs"><summary className="cursor-pointer text-muted">Guía</summary><p className="prose-content mt-1">{iv.guide}</p></details>}
                    {iv.notes && <p className="prose-content text-sm">{iv.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* ---------------- Paso 8 */}
          <Section id="paso-8" className="scroll-mt-20" title={<StepHead n={8} />}>
            <p className="text-sm text-muted">Compare a los candidatos de esta vacante y elija a los 2 mejores. A los demás, agradézcales: se registra que se les agradeció. La decisión es suya; los puntajes solo ayudan.</p>
            {a.status === "SELECTED" || a.status === "HIRED" ? <p className="mt-2 text-sm"><Badge tone="positive">Elegido(a)</Badge></p> : a.thankedAt ? <p className="mt-2 text-sm"><Badge>Se le agradeció el {formatDate(a.thankedAt)}</Badge></p> : canDecide && !closed ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ConfirmAction action={selectCandidateAction} payload={{ id: a.id }} label="Elegir a esta persona" variant="primary" title="Elegir candidato" message="Pasa al periodo de prueba (paso 9). Decisión registrada por usted." />
                <FormDialog title="Agradecer y cerrar su proceso" triggerLabel="Agradecer" triggerIcon="none" triggerVariant="secondary" triggerSize="sm" columns={1} action={thankCandidateAction} hidden={{ id: a.id }}
                  description="Envíele el mensaje (puede usar el botón de WhatsApp) y después confirme aquí."
                  fields={[{ name: "note", label: "Nota interna (opcional)", type: "textarea", rows: 2 }]} />
                <a className="text-sm text-brand hover:underline" href={whatsapp(a.phone, thankText)} target="_blank" rel="noreferrer noopener">Mensaje de agradecimiento por WhatsApp ↗</a>
              </div>
            ) : null}
          </Section>

          {/* ---------------- Paso 9 */}
          <Section id="paso-9" className="scroll-mt-20" title={<StepHead n={9} />}>
            {a.trialDuration ? (
              <DetailList items={[
                { label: "Duración", value: label("TrialDuration", a.trialDuration) }, { label: "Modalidad", value: label("TrialMode", a.trialMode) },
                { label: "Contrato", value: a.trialContract ? "Con contrato" : "Sin contrato" }, { label: "Notas", value: a.trialNotes, full: true },
              ]} />
            ) : <p className="text-sm text-muted">{a.status === "SELECTED" ? "Acuerde con la persona el periodo de prueba." : "Se llena cuando la persona es elegida (paso 8)."}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {canEdit && a.status === "SELECTED" && (
                <FormDialog title="Periodo de prueba" triggerLabel={a.trialDuration ? "Editar periodo de prueba" : "Acordar periodo de prueba"} triggerIcon="none" triggerSize="sm" triggerVariant={a.trialDuration ? "secondary" : "primary"} columns={1} action={saveTrialAction} hidden={{ id: a.id }}
                  defaultValues={{ trialDuration: a.trialDuration ?? "1M", trialMode: a.trialMode ?? "NORMAL", trialContract: a.trialContract ? "yes" : "no", trialNotes: a.trialNotes ?? "" }}
                  fields={[
                    { name: "trialDuration", label: "Duración", type: "select", options: options("TrialDuration"), required: true, info: "El plan de capacitación dura lo mismo (1, 2 o 3 meses)." },
                    { name: "trialMode", label: "Modalidad", type: "select", options: options("TrialMode"), required: true },
                    { name: "trialContract", label: "¿Con contrato?", type: "select", options: [{ value: "yes", label: "Sí, con contrato" }, { value: "no", label: "No" }], required: true },
                    { name: "trialNotes", label: "Acuerdos", type: "textarea", rows: 3, placeholder: "P. ej. Proyecto: acomodar todo el almacén en 3 semanas." },
                  ]} />
              )}
              {a.status === "SELECTED" && can(ctx, "recruitment:hire", b) && can(ctx, "hr:create", b) && !a.employee && (
                <FormDialog title="Contratar" description="Se crea su expediente con los datos de la solicitud (sin volver a capturar) y su plan de capacitación con la duración del periodo de prueba." triggerLabel="Contratar" triggerIcon="none" action={hireApplicantAction}
                  hidden={{ applicationId: a.id }} successMessage="Contratación registrada: expediente y plan de capacitación creados." redirectTo="/reclutamiento/capacitacion"
                  defaultValues={{ hireDate: new Date().toISOString().slice(0, 10), employmentType: a.trialDuration ? "PROBATION" : a.vacancy.employmentType, positionId: a.vacancy.positionId ?? "", departmentId: a.vacancy.departmentId ?? "" }}
                  fields={[
                    { name: "hireDate", label: "Fecha de ingreso", type: "date", required: true, info: "También es el inicio del plan de capacitación." },
                    { name: "employmentType", label: "Tipo de contratación", type: "select", options: options("EmploymentType"), required: true },
                    { name: "positionId", label: "Puesto", type: "select", options: posOpts, emptyLabel: "—", info: "Con el puesto se arma la lista de lo que debe aprender." },
                    { name: "departmentId", label: "Departamento", type: "select", options: deptOpts, emptyLabel: "—" },
                    ...(can(ctx, "hr:edit_compensation", b) ? [{ name: "salary", label: "Sueldo", type: "money" as const }, { name: "payPeriod", label: "Periodicidad", type: "select" as const, options: options("PayPeriod"), emptyLabel: "—" }] : []),
                  ]} />
              )}
            </div>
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
