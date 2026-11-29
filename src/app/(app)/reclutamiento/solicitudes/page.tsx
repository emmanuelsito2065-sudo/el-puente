import { requirePage } from "@/server/context";
import { branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, Pagination, listParams } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { branchNameMap } from "@/server/services/lookups";
import { options } from "@/lib/labels";
import { formatDate } from "@/lib/dates";

export const metadata = { title: "Solicitudes" };

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const p = listParams(await searchParams);
  const vacancyScope = { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view") };
  const where = {
    organizationId: ctx.orgId,
    vacancy: vacancyScope,
    ...(p.get("estado") ? { status: p.get("estado") as "RECEIVED" } : {}),
    ...(p.get("vacante") ? { vacancyId: p.get("vacante") } : {}),
    ...(p.q ? { OR: [{ firstName: { contains: p.q, mode: "insensitive" as const } }, { lastName: { contains: p.q, mode: "insensitive" as const } }, { email: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total, vacancies, bmap] = await Promise.all([
    db.application.findMany({ where, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize, include: { vacancy: true, responses: { select: { percentage: true } } } }),
    db.application.count({ where }),
    db.jobVacancy.findMany({ where: vacancyScope, orderBy: { createdAt: "desc" }, select: { id: true, title: true } }),
    branchNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <ListFilters filters={[
        { name: "q", label: "Nombre o correo", type: "search" },
        { name: "vacante", label: "Vacante", type: "select", options: vacancies.map((v) => ({ value: v.id, label: v.title })) },
        { name: "estado", label: "Estado", type: "select", options: options("ApplicationStatus") },
      ]} />
      <DataTable rows={rows} rowHref={(a) => `/reclutamiento/solicitudes/${a.id}`} empty={<EmptyState title="No hay solicitudes" description="Las solicitudes llegan a través del enlace público de cada vacante publicada." />}
        columns={[
          { key: "n", header: "Candidato", cell: (a) => `${a.firstName} ${a.lastName}` },
          { key: "v", header: "Vacante", cell: (a) => a.vacancy.title },
          { key: "b", header: "Sucursal", cell: (a) => bmap.get(a.vacancy.branchId) },
          { key: "d", header: "Recibida", cell: (a) => formatDate(a.createdAt) },
          { key: "q", header: "Cuestionario", align: "right", cell: (a) => (a.responses[0] ? `${a.responses[0].percentage.toFixed(1)}%` : "—") },
          { key: "s", header: "Estado", cell: (a) => <StatusBadge group="ApplicationStatus" value={a.status} /> },
        ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
