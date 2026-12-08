import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { Badge } from "@/components/ui";
import { saveQuestionAction, saveQuestionnaireAction } from "@/app/actions/recruitment";
import type { FieldDef } from "@/components/shared/entity-form";
import { ExportCsvButton } from "@/components/shared/export-csv";
import { CopyField } from "@/components/shared/copy-field";
import { positionOptions } from "@/server/services/lookups";
import { questionnaireFields } from "../fields";

const QFIELDS: FieldDef[] = [
  { name: "criterion", label: "Criterio", required: true, placeholder: "P. ej. Atención al cliente" },
  { name: "type", label: "Tipo", type: "select", required: true, options: [{ value: "SINGLE_CHOICE", label: "Opción única" }, { value: "SCALE", label: "Escala" }, { value: "TEXT", label: "Respuesta abierta (no puntúa)" }] },
  { name: "text", label: "Pregunta", type: "textarea", rows: 2, required: true },
  { name: "weight", label: "Ponderación", required: true, help: "Multiplica el puntaje de la respuesta. 1 = normal." },
  { name: "required", label: "Obligatoria", type: "checkbox", placeholder: "Respuesta obligatoria" },
  { name: "isActive", label: "Activa", type: "checkbox", placeholder: "Pregunta activa" },
  { name: "optionsText", label: "Opciones (una por línea: texto | puntaje)", type: "textarea", rows: 6, showIf: { field: "type", in: ["SINGLE_CHOICE", "SCALE"] }, help: "Si la pregunta ya tiene respuestas, sus opciones se conservan para no alterar resultados históricos." },
];

export default async function QuestionnaireDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("recruitment:view");
  const { id } = await params;
  const q = await db.questionnaire.findFirst({ where: { id, organizationId: ctx.orgId }, include: { questions: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } }, _count: { select: { answers: true } } } } } });
  if (!q) notFound();
  const canEdit = can(ctx, "recruitment:edit", null);
  const positions = await positionOptions(ctx.orgId);
  const responses = await db.questionnaireResponse.findMany({ where: { questionnaireId: q.id, application: { organizationId: ctx.orgId } }, include: { application: { include: { vacancy: true } } }, orderBy: { submittedAt: "desc" } });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/reclutamiento/cuestionarios" className="text-sm text-muted hover:text-ink">← Cuestionarios</Link>
          <h2 className="mt-1 text-lg font-semibold">{q.name}</h2>
          <p className="text-sm text-muted">Puesto: {positions.find((o) => o.value === q.positionId)?.label ?? "Cualquiera"}</p>
          {q.description && <p className="prose-content mt-1 max-w-3xl text-sm">{q.description}</p>}
        </div>
        <div className="flex gap-2">
          {can(ctx, "recruitment:export") && (
            <ExportCsvButton filename={`resultados-${q.id}.csv`} rows={[["Candidato", "Vacante", "Puntaje", "Máximo", "Porcentaje", "Fecha"], ...responses.map((r) => [`${r.application.firstName} ${r.application.lastName}`, r.application.vacancy.title, r.totalScore.toFixed(2), r.maxScore.toFixed(2), r.percentage.toFixed(2), r.submittedAt.toISOString().slice(0, 10)])]} label="Exportar resultados" />
          )}
          {canEdit && <FormDialog title="Editar cuestionario" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveQuestionnaireAction} hidden={{ id: q.id }} defaultValues={{ name: q.name, description: q.description ?? "", isActive: q.isActive, formUrl: q.formUrl ?? "", positionId: q.positionId ?? "" }}
            fields={questionnaireFields(positions)} />}
          {canEdit && <FormDialog wide title="Nueva pregunta" triggerLabel="Nueva pregunta" action={saveQuestionAction} hidden={{ questionnaireId: q.id }} defaultValues={{ type: "SINGLE_CHOICE", weight: "1", required: true, isActive: true }} fields={QFIELDS} />}
        </div>
      </div>
      <Section title="Enlace de Google Forms (paso 5)" info="Este es el enlace que se envía al candidato. Ábralo para revisar las respuestas en Google Forms.">
        {q.formUrl ? <CopyField value={q.formUrl} /> : <p className="text-sm text-warning">Sin enlace. Use «Editar» para pegar el enlace de Google Forms.</p>}
      </Section>
      <Section title={`Preguntas con puntaje automático (${q.questions.filter((x) => x.isActive).length} activas de ${q.questions.length})`} flush>
        <ol className="divide-y divide-border">
          {q.questions.map((x, i) => (
            <li key={x.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3 ${x.isActive ? "" : "opacity-60"}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted"><span>{i + 1}</span><Badge>{x.criterion}</Badge><span>Ponderación {x.weight.toString()}</span>{!x.isActive && <Badge tone="warning">Inactiva</Badge>}{x._count.answers > 0 && <span>{x._count.answers} respuestas</span>}</div>
                <p className="mt-1 text-sm">{x.text}</p>
                {x.options.length > 0 && <p className="mt-1 text-xs text-muted">{x.options.map((o) => `${o.label} (${o.score.toString()})`).join(" · ")}</p>}
              </div>
              {canEdit && <FormDialog wide title="Editar pregunta" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveQuestionAction} hidden={{ id: x.id, questionnaireId: q.id }}
                defaultValues={{ criterion: x.criterion, type: x.type, text: x.text, weight: x.weight.toString(), required: x.required, isActive: x.isActive, optionsText: x.options.map((o) => `${o.label} | ${o.score.toString()}`).join("\n") }} fields={QFIELDS} />}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
