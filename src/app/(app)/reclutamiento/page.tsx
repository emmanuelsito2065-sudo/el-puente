import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveVacancyAction } from "@/app/actions/recruitment";
import { branchOptions, branchNameMap, departmentOptions, positionOptions, userOptions, defaultBranchValue } from "@/server/services/lookups";
import { options } from "@/lib/labels";
import { formatDate } from "@/lib/dates";
import { vacancyFields } from "./fields";

export const metadata = { title: "Vacantes" };

export default async function VacanciesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const p = listParams(await searchParams);
  const st = p.get("estado");
  const where = { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view"), ...(st ? { status: st as "PUBLISHED" } : {}), ...(p.q ? { title: { contains: p.q, mode: "insensitive" as const } } : {}) };
  const [rows, bopts, bmap, dopts, popts, uopts, qs] = await Promise.all([
    db.jobVacancy.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { applications: true } } } }),
    branchOptions(ctx, "recruitment:create"), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), userOptions(ctx),
    db.questionnaire.findMany({ where: { organizationId: ctx.orgId, isActive: true } }),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Cada vacante publicada genera un enlace público para recibir solicitudes sin necesidad de cuenta.</p>
        {can(ctx, "recruitment:create") && (
          <FormDialog wide title="Nueva vacante" triggerLabel="Nueva vacante" action={saveVacancyAction} redirectTo="/reclutamiento/vacantes/" redirectWithId
            defaultValues={{ branchId: defaultBranchValue(ctx, "recruitment:create", false), employmentType: "FULL_TIME", openings: "1" }}
            fields={vacancyFields({ branches: bopts, departments: dopts, positions: popts, users: uopts, questionnaires: qs.map((q) => ({ value: q.id, label: q.name })) })} />
        )}
      </div>
      <ListFilters filters={[{ name: "q", label: "Buscar vacante", type: "search" }, { name: "estado", label: "Estado", type: "select", options: options("VacancyStatus") }]} />
      <DataTable
        rows={rows}
        rowHref={(v) => `/reclutamiento/vacantes/${v.id}`}
        empty={<EmptyState title="No hay vacantes" description="Defina una vacante con su descripción, requisitos y perfil para iniciar un proceso de selección." />}
        columns={[
          { key: "t", header: "Vacante", cell: (v) => v.title },
          { key: "b", header: "Sucursal", cell: (v) => bmap.get(v.branchId) },
          { key: "o", header: "Plazas", align: "right", cell: (v) => v.openings },
          { key: "a", header: "Solicitudes", align: "right", cell: (v) => v._count.applications },
          { key: "p", header: "Publicada", cell: (v) => formatDate(v.publishedAt) },
          { key: "c", header: "Cierre", cell: (v) => formatDate(v.closesAt) },
          { key: "s", header: "Estado", cell: (v) => <StatusBadge group="VacancyStatus" value={v.status} /> },
        ]}
      />
    </Card>
  );
}
