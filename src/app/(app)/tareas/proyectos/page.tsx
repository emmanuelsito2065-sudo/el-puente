import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveProjectAction } from "@/app/actions/work";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { projectFields } from "./fields";

export const metadata = { title: "Proyectos" };

export default async function ProjectsPage() {
  const ctx = await requirePage("tasks:view");
  const scope = branchScope(ctx, "tasks:view", { corporateVisible: true });
  const [rows, bopts, bmap, uopts, umap, objectives, plans] = await Promise.all([
    db.project.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...scope }, orderBy: { createdAt: "desc" }, include: { tasks: { where: { archivedAt: null }, select: { status: true } } } }),
    branchOptions(ctx, "tasks:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, select: { id: true, title: true } }),
    db.actionPlan.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, title: true } }),
  ]);
  const fields = projectFields({ branches: bopts, users: uopts, objectives: objectives.map((o) => ({ value: o.id, label: o.title })), plans: plans.map((p) => ({ value: p.id, label: p.title })) });
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/tareas", label: "Tareas" }} title="Proyectos" description="Agrupan tareas con responsable, fechas, presupuesto y relación con objetivos estratégicos."
        actions={can(ctx, "tasks:create") ? <FormDialog wide title="Nuevo proyecto" triggerLabel="Nuevo proyecto" action={saveProjectAction} fields={fields} redirectTo="/tareas/proyectos/" redirectWithId defaultValues={{ status: "PLANNED", branchId: defaultBranchValue(ctx, "tasks:create") }} /> : null} />
      <Card>
        <DataTable rows={rows} rowHref={(p) => `/tareas/proyectos/${p.id}`} empty={<EmptyState title="Sin proyectos" />} columns={[
          { key: "n", header: "Proyecto", cell: (p) => p.name }, { key: "o", header: "Responsable", cell: (p) => (p.ownerUserId ? umap.get(p.ownerUserId) : "—") },
          { key: "f", header: "Periodo", cell: (p) => `${formatDate(p.startDate)} – ${formatDate(p.dueDate)}` },
          { key: "a", header: "Avance", align: "right", cell: (p) => (p.tasks.length ? `${Math.round((p.tasks.filter((t) => t.status === "DONE").length / p.tasks.length) * 100)}% (${p.tasks.length} tareas)` : "—") },
          { key: "b", header: "Presupuesto", align: "right", cell: (p) => (p.budget ? formatMXN(p.budget) : "—") }, { key: "s", header: "Ámbito", cell: (p) => branchLabel(bmap, p.branchId) },
          { key: "st", header: "Estado", cell: (p) => <StatusBadge group="WorkStatus" value={p.status} /> },
        ]} />
      </Card>
    </div>
  );
}
