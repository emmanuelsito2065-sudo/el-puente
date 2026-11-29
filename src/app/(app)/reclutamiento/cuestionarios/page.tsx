import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveQuestionnaireAction } from "@/app/actions/recruitment";

export const metadata = { title: "Cuestionarios" };

export default async function QuestionnairesPage() {
  const ctx = await requirePage("recruitment:view");
  const rows = await db.questionnaire.findMany({ where: { organizationId: ctx.orgId }, orderBy: { createdAt: "asc" }, include: { _count: { select: { questions: { where: { isActive: true } }, responses: true } } } });
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="max-w-2xl text-sm text-muted">Cuestionarios editables de evaluación laboral. Deben ser pertinentes al puesto y no discriminatorios. No son pruebas psicológicas.</p>
        {can(ctx, "recruitment:edit", null) && <FormDialog title="Nuevo cuestionario" triggerLabel="Nuevo cuestionario" action={saveQuestionnaireAction} redirectTo="/reclutamiento/cuestionarios/" redirectWithId defaultValues={{ isActive: true }}
          fields={[{ name: "name", label: "Nombre", required: true, full: true }, { name: "description", label: "Descripción", type: "textarea" }, { name: "isActive", label: "Activo", type: "checkbox", placeholder: "Activo" }]} />}
      </div>
      <DataTable rows={rows} rowHref={(q) => `/reclutamiento/cuestionarios/${q.id}`} empty={<EmptyState title="Sin cuestionarios" />}
        columns={[
          { key: "n", header: "Cuestionario", cell: (q) => q.name },
          { key: "d", header: "", cell: (q) => (q.isDefault ? <Badge tone="info">Predeterminado</Badge> : null) },
          { key: "q", header: "Preguntas activas", align: "right", cell: (q) => q._count.questions },
          { key: "r", header: "Respuestas recibidas", align: "right", cell: (q) => q._count.responses },
          { key: "s", header: "Estado", cell: (q) => (q.isActive ? <Badge tone="positive">Activo</Badge> : <Badge>Inactivo</Badge>) },
        ]} />
    </Card>
  );
}
