import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveVacancyAction } from "@/app/actions/recruitment";
import Link from "next/link";
import { branchOptions, branchNameMap, departmentOptions, userOptions, defaultBranchValue } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { options } from "@/lib/labels";
import { formatDate } from "@/lib/dates";
import { vacancyFields } from "./fields";

export const metadata = { title: "Vacantes" };

export default async function VacanciesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("recruitment:view");
  const p = listParams(await searchParams);
  const st = p.get("estado");
  const where = { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view"), ...(st ? { status: st as "PUBLISHED" } : {}), ...(p.q ? { title: { contains: p.q, mode: "insensitive" as const } } : {}) };
  const [rows, bopts, bmap, dopts, uopts, notice] = await Promise.all([
    db.jobVacancy.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { applications: true } } } }),
    branchOptions(ctx, "recruitment:create"), branchNameMap(ctx.orgId), departmentOptions(ctx.orgId), userOptions(ctx),
    getSetting(ctx.orgId, "recruitment.privacyNotice"),
  ]);
  return (
    <div className="space-y-4">
    {!notice && (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning">
        <span><strong>Falta el aviso de privacidad para candidatos.</strong> Sin él no se pueden publicar vacantes ni guardar solicitudes.</span>
        <Link href="/reclutamiento/aviso" className="rounded-md bg-white px-3 py-1.5 font-medium text-ink shadow-sm hover:bg-canvas">Registrar aviso</Link>
      </div>
    )}
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Paso 0: cree la vacante con sus datos básicos. Después siga «Reclutamiento 10 pasos» para describirla, publicarla y elegir a la persona.</p>
        {can(ctx, "recruitment:create") && (
          <FormDialog wide title="Nueva vacante" triggerLabel="Nueva vacante" action={saveVacancyAction} redirectTo="/reclutamiento/pasos?vacante=" redirectWithId
            defaultValues={{ branchId: defaultBranchValue(ctx, "recruitment:create", false), employmentType: "FULL_TIME", openings: "1" }}
            fields={vacancyFields({ branches: bopts, departments: dopts, users: uopts })} />
        )}
      </div>
      <ListFilters filters={[{ name: "q", label: "Buscar vacante", type: "search" }, { name: "estado", label: "Estado", type: "select", options: options("VacancyStatus") }]} />
      <DataTable
        rows={rows}
        rowHref={(v) => `/reclutamiento/pasos?vacante=${v.id}`}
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
    </div>
  );
}
