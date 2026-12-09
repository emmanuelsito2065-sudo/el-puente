import { redirect } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { createEvaluationAction } from "@/app/actions/performance";
import { employeeOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { options } from "@/lib/labels";
import { Badge } from "@/components/ui";
import { InfoTip } from "@/components/shared/info-tip";
import { scaleName } from "@/lib/performance";

export const metadata = { title: "Evaluaciones de desempeño" };

export default async function EvaluationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage(["performance:view", "performance:view_own", "bonuses:view"]);
  if (!can(ctx, "performance:view") && !can(ctx, "performance:view_own")) redirect("/desempeno/bonos");
  const p = listParams(await searchParams);
  const full = can(ctx, "performance:view");
  const where = {
    employee: full ? { organizationId: ctx.orgId, ...branchScope(ctx, "performance:view") } : { id: ctx.user.employeeId ?? "__none__" },
    // Borradores: la evaluación del jefe solo la ve el jefe; la autoevaluación solo la ve la persona.
    ...(full
      ? { NOT: { kind: "SELF", status: "DRAFT" as const, employeeId: { not: ctx.user.employeeId ?? "__none__" } } }
      : { OR: [{ kind: "SELF" }, { status: { not: "DRAFT" as const } }] }),
    ...(p.get("estado") ? { status: p.get("estado") as "DRAFT" } : {}),
  };
  const [rows, total, empOpts, templates, umap] = await Promise.all([
    db.evaluation.findMany({ where, orderBy: { periodEnd: "desc" }, skip: p.skip, take: p.pageSize, include: { employee: true, template: true } }),
    db.evaluation.count({ where }),
    can(ctx, "performance:create") ? employeeOptions(ctx, "performance:create") : Promise.resolve([]),
    db.evaluationTemplate.findMany({ where: { organizationId: ctx.orgId, isActive: true } }),
    userNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="flex items-center gap-1 text-sm text-muted">Calificación de 1 a 5 en criterios generales y en las responsabilidades del puesto. La persona también hace su autoevaluación para compararlas.
          <InfoTip text="1 Insuficiente · 2 Por mejorar · 3 Cumple (lo esperado) · 4 Supera · 5 Sobresaliente. Si sale menos de 3, el sistema sugiere un plan de capacitación." /></p>
        {can(ctx, "performance:create") && <FormDialog title="Nueva evaluación" triggerLabel="Nueva evaluación" action={createEvaluationAction} redirectTo="/desempeno/evaluaciones/" redirectWithId
          fields={[
            { name: "employeeId", label: "Empleado", type: "select", options: empOpts.filter((o) => o.value !== ctx.user.employeeId), required: true, full: true },
            { name: "templateId", label: "Plantilla", type: "select", options: templates.map((t) => ({ value: t.id, label: t.name })), required: true, full: true, info: "Use la plantilla del puesto de la persona. Se crean en «Plantillas de evaluación» con el botón «Crear plantilla para un puesto»." },
            { name: "periodStart", label: "Inicio del periodo", type: "date", required: true },
            { name: "periodEnd", label: "Fin del periodo", type: "date", required: true },
          ]} />}
      </div>
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("EvaluationStatus") }]} />
      <DataTable rows={rows} rowHref={(e) => `/desempeno/evaluaciones/${e.id}`} empty={<EmptyState title="Sin evaluaciones" />} columns={[
        { key: "e", header: "Empleado", cell: (e) => fullName(e.employee) },
        { key: "k", header: "Tipo", cell: (e) => (e.kind === "SELF" ? <Badge tone="info">Autoevaluación</Badge> : <Badge>Del jefe</Badge>) },
        { key: "t", header: "Plantilla", cell: (e) => e.template.name },
        { key: "p", header: "Periodo", cell: (e) => `${formatDate(e.periodStart)} – ${formatDate(e.periodEnd)}` },
        { key: "v", header: "Evaluador", cell: (e) => umap.get(e.evaluatorUserId) },
        { key: "s", header: "Resultado", align: "right", cell: (e) => (e.overallScore ? <span>{e.overallScore.toFixed(2)} / 5 <span className="text-xs text-muted">{scaleName(e.overallScore.toString())}</span></span> : "—") },
        { key: "st", header: "Estado", cell: (e) => <StatusBadge group="EvaluationStatus" value={e.status} /> },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
