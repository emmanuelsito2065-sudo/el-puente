import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { CopyField } from "@/components/shared/copy-field";
import { InfoTip } from "@/components/shared/info-tip";
import { PdfButton } from "@/components/shared/pdf-button";
import { saveStep1Action, saveStep2Action, saveStep3Action, saveStep10Action, setVacancyStatusAction } from "@/app/actions/recruitment";
import { branchNameMap, positionOptions } from "@/server/services/lookups";
import { RECRUITMENT_STEPS, candidateStep, MIN_REFERENCES } from "@/lib/recruitment";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label } from "@/lib/labels";
import { fullName, cn } from "@/lib/utils";
import { step1Fields, step2Fields, step3Fields, step10Fields } from "./fields";

export const metadata = { title: "Reclutamiento 10 pasos" };

/** Lo que dice el método en cada paso (el propietario lo aprobó así). */
const GUIDE: Record<number, string[]> = {
  1: ["Escriba qué hará la persona y los requisitos reales del trabajo.", "No pida género, edad ni apariencia: escriba lo que de verdad se necesita (p. ej. «cargar cajas de hasta 25 kg»)."],
  2: ["Defina a la persona ideal: escolaridad, experiencia, habilidades, actitudes y su estilo de comportamiento (DISC).", "Con esto compara a los candidatos en el filtro y en la entrevista."],
  3: ["Publique en Facebook, en un cartel en la tienda y por WhatsApp. Use el texto que se arma solo con los pasos 1 y 2.", "El cartel en PDF se imprime en hoja carta."],
  4: ["Revise cada solicitud contra el perfil ideal y decida: «Pasa» o «No pasa».", "Los que no pasan quedan descartados con el motivo (solo uso interno)."],
  5: ["Envíe el cuestionario exprés (Google Forms) a quienes pasaron el filtro.", "Revise las respuestas y marque «Cumple» o «No cumple»."],
  6: [`Llame al menos a ${MIN_REFERENCES} referencias de trabajos anteriores y anote lo que le dijeron.`, "Solo cuentan las referencias con las que sí pudo hablar."],
  7: ["Empiece puntual. Primero «venda» el ADN del negocio: quiénes somos, qué valoramos y por qué es buen lugar para trabajar.", "Después haga las preguntas y califique cada criterio del 1 al 5."],
  8: ["Compare y elija a los 2 mejores. A los demás, agradézcales su tiempo (se registra que se les agradeció).", "La decisión la toma usted; los puntajes solo ayudan."],
  9: ["Acuerde el periodo de prueba: 1 o 2 meses, por proyecto o por servicios, con o sin contrato.", "Al contratar, el plan de capacitación toma esta duración."],
  10: ["Capacite a la persona con su plan: lista de lo que debe aprender, material de apoyo y paso a paso.", "Al final del periodo de prueba se registra la evaluación."],
};

function postSuggestion(v: { title: string; schedule: string | null; description: string; requirements: string | null; responsibilities: string | null; salaryMin: { toString(): string } | null; salaryMax: { toString(): string } | null; showSalary: boolean }, branch: string, url: string | null) {
  return [
    `¡ESTAMOS CONTRATANDO! — ${v.title}`,
    `Sucursal: ${branch}`,
    v.schedule ? `Horario: ${v.schedule}` : null,
    v.showSalary && v.salaryMin ? `Sueldo: ${formatMXN(v.salaryMin)}${v.salaryMax ? ` (hasta ${formatMXN(v.salaryMax)})` : ""}` : null,
    "",
    v.description ? `¿Qué harás?\n${v.description}` : null,
    v.requirements ? `\nRequisitos:\n${v.requirements}` : null,
    v.responsibilities ? `\nTe ofrecemos:\n${v.responsibilities}` : null,
    "",
    url ? `Envía tu solicitud aquí: ${url}` : "Envía tu solicitud en la tienda.",
  ].filter((l) => l !== null).join("\n");
}

export default async function RecruitmentStepsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const sp = await searchParams;
  const vacancies = await db.jobVacancy.findMany({
    where: { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view"), status: { not: "CANCELLED" } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }], select: { id: true, title: true, status: true, branchId: true },
  });
  const bmap = await branchNameMap(ctx.orgId);
  const selectedId = sp.vacante && vacancies.some((x) => x.id === sp.vacante) ? sp.vacante : vacancies[0]?.id;
  const filters = <ListFilters filters={[{ name: "vacante", label: "Vacante", type: "select", allLabel: "Vacante más reciente", options: vacancies.map((x) => ({ value: x.id, label: `${x.title} — ${bmap.get(x.branchId) ?? ""} (${label("VacancyStatus", x.status)})` })) }]} />;
  if (!selectedId) {
    return <Card><EmptyState title="Primero cree una vacante" description="En la pestaña «Vacantes» use «Nueva vacante». Después regrese aquí para seguir los 10 pasos." /></Card>;
  }
  const v = await db.jobVacancy.findFirstOrThrow({
    where: { id: selectedId, organizationId: ctx.orgId },
    include: { steps: true, applications: { include: { references: { select: { result: true } }, interviews: { select: { status: true } }, employee: { select: { id: true } } } } },
  });
  const canEdit = can(ctx, "recruitment:edit", v.branchId);
  const positions = (await positionOptions(ctx.orgId)).filter((p) => p.scope == null || p.scope === v.branchId);
  const plans = await db.trainingPlan.findMany({ where: { organizationId: ctx.orgId, branchId: v.branchId, applicationId: { in: v.applications.map((a) => a.id) } }, include: { items: { select: { doneAt: true } } } });
  const employees = plans.length ? await db.employee.findMany({ where: { id: { in: plans.map((p) => p.employeeId) } }, select: { id: true, firstName: true, lastName: true, secondLastName: true } }) : [];
  const stepData = (n: number) => v.steps.find((s) => s.step === n);
  const bucket = new Map<number | "OUT", typeof v.applications>();
  for (const a of v.applications) {
    const s = candidateStep({ status: a.status, screeningPassed: a.screeningPassed, formResult: a.formResult, references: a.references, interviews: a.interviews, trialDuration: a.trialDuration });
    bucket.set(s, [...(bucket.get(s) ?? []), a]);
  }
  const isDone = (n: number) => {
    if (n <= 3 || n === 10) return !!stepData(n)?.completedAt;
    return v.applications.length > 0 && (bucket.get(n)?.length ?? 0) === 0 && [...bucket.keys()].some((k) => k !== "OUT" && k > n);
  };
  const publicUrl = v.status === "PUBLISHED" ? `${process.env.APP_URL ?? ""}/empleo/${v.publicSlug}` : null;
  const branch = bmap.get(v.branchId) ?? "";
  const defaults = (n: number, extra: Record<string, unknown> = {}) => ({ ...extra, ...((stepData(n)?.data as Record<string, unknown>) ?? {}), completed: !!stepData(n)?.completedAt });
  const shown = (n: number, keys: [string, string][]) => {
    const d = stepData(n)?.data as Record<string, unknown> | undefined;
    if (!d) return <p className="text-sm text-muted">Aún no se llena.</p>;
    return (
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {keys.map(([k, l]) => {
          const val = d[k];
          const txt = Array.isArray(val) ? val.map((x) => label("PublishChannel", String(x))).join(", ") : k === "disc" ? label("DiscStyle", val as string) : k === "publishedOn" ? formatDate(val as string) : k === "positionId" ? positions.find((p) => p.value === val)?.label : (val as string);
          return txt ? <div key={k} className={cn(String(txt).length > 60 && "sm:col-span-2")}><dt className="text-xs text-muted">{l}</dt><dd className="whitespace-pre-line">{txt}</dd></div> : null;
        })}
      </dl>
    );
  };
  const candidates = (n: number) => {
    const list = bucket.get(n) ?? [];
    return (
      <div className="space-y-2">
        <p className="text-sm"><strong className="text-xl">{list.length}</strong> candidato(s) en este paso</p>
        {list.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {list.slice(0, 12).map((a) => <li key={a.id}><Link href={`/reclutamiento/solicitudes/${a.id}`} className="inline-block rounded-full border border-border px-2.5 py-1 text-xs hover:border-brand hover:text-brand">{a.firstName} {a.lastName}</Link></li>)}
            {list.length > 12 && <li className="px-2 py-1 text-xs text-muted">y {list.length - 12} más</li>}
          </ul>
        )}
        <Link className="text-sm text-brand hover:underline" href={`/reclutamiento/solicitudes?vacante=${v.id}&paso=${n}`}>Ver en Solicitudes →</Link>
      </div>
    );
  };

  const body: Record<number, React.ReactNode> = {
    1: shown(1, [["functions", "Qué hará"], ["requirements", "Requisitos"], ["offer", "Qué ofrecemos"], ["positionId", "Puesto del organigrama"]]),
    2: shown(2, [["education", "Escolaridad"], ["experience", "Experiencia"], ["skills", "Habilidades"], ["attitudes", "Actitudes y valores"], ["disc", "Estilo DISC"]]),
    3: (
      <div className="space-y-3">
        {shown(3, [["channels", "Medios"], ["publishedOn", "Publicada el"], ["notes", "Notas"]])}
        {publicUrl ? <div><p className="mb-1 text-xs text-muted">Enlace para que los candidatos envíen su solicitud</p><CopyField value={publicUrl} /></div>
          : <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">La vacante aún no está publicada: el enlace para candidatos se activa al publicarla.</p>}
        <div className="flex flex-wrap gap-2">
          {canEdit && ["DRAFT", "PAUSED", "CLOSED"].includes(v.status) && <ConfirmAction action={setVacancyStatusAction} payload={{ id: v.id, status: "PUBLISHED" }} label="Publicar vacante" variant="primary" title="Publicar vacante" message="Se activará el enlace para que los candidatos envíen su solicitud." />}
          <PdfButton doc="cartel-vacante" id={v.id} label="Cartel para imprimir" title="Cartel «Estamos contratando»" signatures={false} description="Hoja carta lista para imprimir y pegar en la tienda, con los datos de la vacante." />
        </div>
      </div>
    ),
    10: (
      <div className="space-y-2">
        {plans.length === 0 ? <p className="text-sm text-muted">Al contratar a la persona elegida se crea su plan de capacitación automáticamente (con la duración del periodo de prueba).</p> : (
          <ul className="space-y-1 text-sm">
            {plans.map((p) => {
              const e = employees.find((x) => x.id === p.employeeId);
              const pct = p.items.length ? Math.round((p.items.filter((i) => i.doneAt).length / p.items.length) * 100) : 0;
              return <li key={p.id}><Link className="text-brand hover:underline" href={`/reclutamiento/capacitacion/${p.id}`}>{e ? fullName(e) : "Colaborador"}</Link> — {pct}% aprendido · {label("TrainingPlanStatus", p.status)}</li>;
            })}
          </ul>
        )}
        {shown(10, [["notes", "Notas"]])}
      </div>
    ),
  };
  const forms: Record<number, React.ReactNode> = canEdit ? {
    1: <FormDialog wide title="Paso 1 — Descripción del puesto" triggerLabel="Llenar paso 1" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={saveStep1Action} hidden={{ vacancyId: v.id }}
      defaultValues={defaults(1, { functions: v.description, requirements: v.requirements ?? "", offer: v.responsibilities ?? "", positionId: v.positionId ?? "" })} fields={step1Fields(positions)} />,
    2: <FormDialog wide title="Paso 2 — Perfil ideal" triggerLabel="Llenar paso 2" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={saveStep2Action} hidden={{ vacancyId: v.id }} defaultValues={defaults(2)} fields={step2Fields} />,
    3: <FormDialog wide title="Paso 3 — Publicar la vacante" triggerLabel="Llenar paso 3" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" action={saveStep3Action} hidden={{ vacancyId: v.id }}
      defaultValues={defaults(3, { postText: postSuggestion(v, branch, publicUrl), channels: [] })} fields={step3Fields} />,
    10: <FormDialog title="Paso 10 — Capacitación" triggerLabel="Notas / terminar" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" columns={1} action={saveStep10Action} hidden={{ vacancyId: v.id }} defaultValues={defaults(10)} fields={step10Fields} />,
  } : {};

  return (
    <div className="space-y-4">
      <Card>{filters}</Card>
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{v.title}</h2>
            <p className="text-sm text-muted">{branch} · {label("VacancyStatus", v.status)} · {v.applications.length} candidato(s) · {(bucket.get("OUT") ?? []).length} descartado(s)</p>
          </div>
          <Link href={`/reclutamiento/vacantes/${v.id}`} className="text-sm text-brand hover:underline">Datos de la vacante →</Link>
        </div>
        <ol className="mt-4 grid grid-cols-5 gap-1.5 lg:grid-cols-10" aria-label="Avance de los 10 pasos">
          {RECRUITMENT_STEPS.map((s) => (
            <li key={s.n}>
              <a href={`#paso-${s.n}`} className={cn("block rounded-md border px-1.5 py-2 text-center text-xs", isDone(s.n) ? "border-positive bg-positive-soft text-positive" : "border-border hover:border-brand")}>
                <span className="block text-base font-semibold">{isDone(s.n) ? "✓" : s.n}</span>{s.short}
              </a>
            </li>
          ))}
        </ol>
      </Card>
      {RECRUITMENT_STEPS.map((s) => (
        <Card key={s.n} id={`paso-${s.n}`} className="scroll-mt-20">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-3">
            <div className="flex items-start gap-3">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white", isDone(s.n) ? "bg-positive" : "bg-brand")}>{s.n}</span>
              <div>
                <h3 className="flex items-center gap-1 font-semibold">{s.title}<InfoTip text={s.scope === "candidate" ? "Este paso se registra dentro de cada solicitud (Solicitudes → abrir al candidato)." : "Este paso se llena una vez para toda la vacante."} /></h3>
                {GUIDE[s.n]!.map((g, i) => <p key={i} className="text-sm text-muted">{g}</p>)}
              </div>
            </div>
            {forms[s.n]}
          </div>
          <div className="px-5 py-4">{body[s.n] ?? candidates(s.n)}</div>
        </Card>
      ))}
    </div>
  );
}
