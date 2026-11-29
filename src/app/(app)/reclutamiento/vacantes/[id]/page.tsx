import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Section, DetailList, StatusBadge, DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { CopyField } from "@/components/shared/copy-field";
import { saveVacancyAction, setVacancyStatusAction } from "@/app/actions/recruitment";
import { branchOptions, branchNameMap, departmentOptions, positionOptions, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label } from "@/lib/labels";
import { formValues } from "@/lib/form-values";
import { vacancyFields } from "../../fields";

export default async function VacancyDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("recruitment:view");
  const { id } = await params;
  const v = await db.jobVacancy.findFirst({ where: { id, organizationId: ctx.orgId }, include: { questionnaire: true, applications: { orderBy: { createdAt: "desc" }, include: { responses: { select: { percentage: true } } } } } });
  if (!v || !can(ctx, "recruitment:view", v.branchId)) notFound();
  const [bopts, bmap, dopts, popts, uopts, umap, qs] = await Promise.all([
    branchOptions(ctx, "recruitment:edit"), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId),
    db.questionnaire.findMany({ where: { organizationId: ctx.orgId, isActive: true } }),
  ]);
  const canEdit = can(ctx, "recruitment:edit", v.branchId);
  const fields = vacancyFields({ branches: bopts, departments: dopts, positions: popts, users: uopts, questionnaires: qs.map((q) => ({ value: q.id, label: q.name })) });
  const publicUrl = `${process.env.APP_URL ?? ""}/empleo/${v.publicSlug}`;
  const pipeline = ["RECEIVED", "IN_REVIEW", "SHORTLISTED", "QUESTIONNAIRE_PENDING", "INTERVIEW_SCHEDULED", "IN_EVALUATION", "SELECTED", "HIRED", "REJECTED"];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/reclutamiento" className="text-sm text-muted hover:text-ink">← Vacantes</Link>
          <h2 className="mt-1 text-lg font-semibold">{v.title}</h2>
          <p className="text-sm text-muted">{bmap.get(v.branchId)} · {label("EmploymentType", v.employmentType)} · {v.openings} plaza(s)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge group="VacancyStatus" value={v.status} />
          {canEdit && <FormDialog wide title="Editar vacante" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveVacancyAction} hidden={{ id: v.id }} fields={fields} defaultValues={formValues(v, fields)} />}
          {canEdit && ["DRAFT", "PAUSED", "CLOSED"].includes(v.status) && <ConfirmAction action={setVacancyStatusAction} payload={{ id: v.id, status: "PUBLISHED" }} label="Publicar" variant="primary" title="Publicar vacante" message="Se habilitará el enlace público para recibir solicitudes." />}
          {canEdit && v.status === "PUBLISHED" && <ConfirmAction action={setVacancyStatusAction} payload={{ id: v.id, status: "PAUSED" }} label="Pausar" title="Pausar vacante" message="El enlace público dejará de recibir solicitudes temporalmente." />}
          {canEdit && ["PUBLISHED", "PAUSED"].includes(v.status) && <ConfirmAction action={setVacancyStatusAction} payload={{ id: v.id, status: "CLOSED" }} label="Cerrar" title="Cerrar vacante" message="Se dejarán de recibir solicitudes. Las solicitudes existentes se conservan." reason />}
          {canEdit && !["FILLED", "CANCELLED"].includes(v.status) && <ConfirmAction action={setVacancyStatusAction} payload={{ id: v.id, status: "CANCELLED" }} label="Cancelar" variant="danger" title="Cancelar vacante" message="La vacante se cancelará definitivamente." reason />}
        </div>
      </div>
      {v.status === "PUBLISHED" && (
        <div className="card p-4"><p className="mb-2 text-sm font-medium">Enlace público para candidatos</p><CopyField value={publicUrl} /></div>
      )}
      <Section title="Solicitudes por etapa" flush>
        <div className="grid grid-cols-3 gap-px border-b border-border bg-border sm:grid-cols-5 lg:grid-cols-9">
          {pipeline.map((s) => (
            <Link key={s} href={`/reclutamiento/solicitudes?vacante=${v.id}&estado=${s}`} className="bg-white p-3 text-center hover:bg-canvas">
              <p className="text-xl font-semibold">{v.applications.filter((a) => a.status === s).length}</p>
              <p className="text-[11px] leading-tight text-muted">{label("ApplicationStatus", s)}</p>
            </Link>
          ))}
        </div>
        <DataTable rows={v.applications} rowHref={(a) => `/reclutamiento/solicitudes/${a.id}`} empty={<EmptyState title="Sin solicitudes" description={v.status === "PUBLISHED" ? "Comparta el enlace público para recibir solicitudes." : "Publique la vacante para recibir solicitudes."} />}
          columns={[
            { key: "n", header: "Candidato", cell: (a) => `${a.firstName} ${a.lastName}` },
            { key: "d", header: "Recibida", cell: (a) => formatDate(a.createdAt) },
            { key: "q", header: "Cuestionario", align: "right", cell: (a) => (a.responses[0] ? `${a.responses[0].percentage.toFixed(1)}%` : "—") },
            { key: "s", header: "Estado", cell: (a) => <StatusBadge group="ApplicationStatus" value={a.status} /> },
          ]} />
      </Section>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section className="lg:col-span-2" title="Descripción del puesto">
          <DetailList items={[
            { label: "Horario", value: v.schedule }, { label: "Cierre", value: formatDate(v.closesAt) },
            { label: "Rango de sueldo", value: v.salaryMin ? `${formatMXN(v.salaryMin)}${v.salaryMax ? ` – ${formatMXN(v.salaryMax)}` : ""}${v.showSalary ? " (visible)" : " (no visible)"}` : null },
            { label: "Responsable del proceso", value: v.ownerUserId ? umap.get(v.ownerUserId) : null },
            { label: "Cuestionario", value: v.questionnaire?.name ?? "Predeterminado" },
            { label: "Descripción", value: <span className="prose-content">{v.description}</span>, full: true },
            { label: "Responsabilidades", value: <span className="prose-content">{v.responsibilities}</span>, full: true },
            { label: "Requisitos", value: <span className="prose-content">{v.requirements}</span>, full: true },
            { label: "Perfil del candidato", value: <span className="prose-content">{v.candidateProfile}</span>, full: true },
          ]} />
        </Section>
        <Section title="Historial"><HistoryPanel entityType="JobVacancy" entityId={v.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
