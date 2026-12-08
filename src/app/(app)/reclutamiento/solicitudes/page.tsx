import { requirePage } from "@/server/context";
import { branchScope, can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, Pagination, listParams } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { FormDialog } from "@/components/shared/dialogs";
import { addManualApplicationAction } from "@/app/actions/recruitment";
import { branchNameMap } from "@/server/services/lookups";
import { options, label } from "@/lib/labels";
import { formatDate } from "@/lib/dates";
import { candidateStep, RECRUITMENT_STEPS } from "@/lib/recruitment";
import { manualApplicationFields } from "./fields";

export const metadata = { title: "Solicitudes" };

const stepLabel = (s: number | "OUT") => (s === "OUT" ? "Descartado" : `${s}. ${RECRUITMENT_STEPS[s - 1]!.short}`);

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const p = listParams(await searchParams);
  const vacancyScope = { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view") };
  const paso = p.get("paso");
  const where = {
    organizationId: ctx.orgId,
    vacancy: vacancyScope,
    ...(p.get("estado") ? { status: p.get("estado") as "RECEIVED" } : {}),
    ...(p.get("vacante") ? { vacancyId: p.get("vacante") } : {}),
    ...(p.get("origen") ? { source: p.get("origen") } : {}),
    ...(p.q ? { OR: [{ firstName: { contains: p.q, mode: "insensitive" as const } }, { lastName: { contains: p.q, mode: "insensitive" as const } }, { email: { contains: p.q, mode: "insensitive" as const } }, { phone: { contains: p.q } }] } : {}),
  };
  const include = { vacancy: true, references: { select: { result: true } }, interviews: { select: { status: true } } } as const;
  const [all, vacancies, bmap] = await Promise.all([
    db.application.findMany({ where, orderBy: { createdAt: "desc" }, include, ...(paso ? {} : { skip: p.skip, take: p.pageSize }) }),
    db.jobVacancy.findMany({ where: vacancyScope, orderBy: { createdAt: "desc" }, select: { id: true, title: true, status: true, branchId: true } }),
    branchNameMap(ctx.orgId),
  ]);
  const withStep = all.map((a) => ({ ...a, step: candidateStep(a) }));
  const filtered = paso ? withStep.filter((a) => String(a.step) === paso) : withStep;
  const total = paso ? filtered.length : await db.application.count({ where });
  const rows = paso ? filtered.slice(p.skip, p.skip + p.pageSize) : filtered;
  const writable = vacancies.filter((v) => !["FILLED", "CANCELLED"].includes(v.status) && can(ctx, "recruitment:edit", v.branchId));
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Aquí llegan las solicitudes del enlace público. Si alguien llegó por Facebook, por el letrero o en persona, captúrelo con «Agregar candidato».</p>
        {writable.length > 0 && (
          <FormDialog wide title="Agregar candidato" triggerLabel="Agregar candidato" action={addManualApplicationAction} redirectTo="/reclutamiento/solicitudes/" redirectWithId
            defaultValues={{ vacancyId: p.get("vacante") && writable.some((v) => v.id === p.get("vacante")) ? p.get("vacante") : writable[0]!.id, source: "WALK_IN" }}
            fields={manualApplicationFields(writable.map((v) => ({ value: v.id, label: `${v.title} — ${bmap.get(v.branchId) ?? ""}` })))} />
        )}
      </div>
      <ListFilters filters={[
        { name: "q", label: "Nombre, correo o teléfono", type: "search" },
        { name: "vacante", label: "Vacante", type: "select", options: vacancies.map((v) => ({ value: v.id, label: v.title })) },
        { name: "paso", label: "Paso", type: "select", options: [...RECRUITMENT_STEPS.filter((s) => s.n >= 4 && s.n <= 10).map((s) => ({ value: String(s.n), label: stepLabel(s.n) })), { value: "OUT", label: "Descartados" }] },
        { name: "origen", label: "Cómo llegó", type: "select", options: options("ApplicationSource") },
      ]} />
      <DataTable rows={rows} rowHref={(a) => `/reclutamiento/solicitudes/${a.id}`}
        empty={<EmptyState title="No hay solicitudes" description="Publique una vacante y comparta su enlace, o capture a mano a quien llegue por otro medio." />}
        columns={[
          { key: "n", header: "Candidato", cell: (a) => `${a.firstName} ${a.lastName}` },
          { key: "v", header: "Vacante", cell: (a) => a.vacancy.title },
          { key: "b", header: "Sucursal", cell: (a) => bmap.get(a.vacancy.branchId) },
          { key: "o", header: "Cómo llegó", cell: (a) => label("ApplicationSource", a.source) },
          { key: "d", header: "Recibida", cell: (a) => formatDate(a.createdAt) },
          { key: "p", header: "Paso", cell: (a) => stepLabel(a.step) },
          { key: "s", header: "Estado", cell: (a) => <StatusBadge group="ApplicationStatus" value={a.status} /> },
        ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
