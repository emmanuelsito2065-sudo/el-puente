import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveProcedureAction } from "@/app/actions/content";
import { branchOptions, branchNameMap, branchLabel, userOptions, departmentOptions, positionOptions, defaultBranchValue } from "@/server/services/lookups";
import { effectiveRecords } from "@/lib/settings-registry";
import { label, options, tone } from "@/lib/labels";
import { procedureFields } from "./fields";

export const metadata = { title: "Procedimientos" };

export default async function ProceduresPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("procedures:view");
  const sp = await searchParams;
  const canManage = can(ctx, "procedures:edit");
  const all = await db.procedure.findMany({
    where: {
      organizationId: ctx.orgId, ...branchScope(ctx, "procedures:view", { corporateVisible: true }),
      ...(canManage ? (sp.estado ? { status: sp.estado as "APPROVED" } : { status: { not: "ARCHIVED" as const } }) : { status: "APPROVED" as const }),
      ...(sp.q ? { OR: [{ title: { contains: sp.q, mode: "insensitive" as const } }, { code: { contains: sp.q, mode: "insensitive" as const } }] } : {}),
      ...(sp.departamento ? { departmentId: sp.departamento } : {}),
    },
    orderBy: { code: "asc" }, include: { department: true, position: true },
  });
  const rows = ctx.activeBranchId ? effectiveRecords(all.map((p) => ({ ...p, baseId: p.baseProcedureId })), ctx.activeBranchId) : all.map((p) => ({ ...p, baseId: p.baseProcedureId, inheritance: (p.branchId ? (p.baseProcedureId ? "BRANCH_OVERRIDE" : "BRANCH_ONLY") : "CORPORATE") as "CORPORATE" | "BRANCH_OVERRIDE" | "BRANCH_ONLY" }));
  const [bopts, bmap, uopts, dopts, popts] = await Promise.all([branchOptions(ctx, "procedures:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), departmentOptions(ctx.orgId), positionOptions(ctx.orgId)]);
  return (
    <div className="space-y-6">
      <PageHeader title="Procedimientos y estándares" description={ctx.activeBranchId ? `Vista efectiva para ${bmap.get(ctx.activeBranchId)}: procedimientos corporativos heredados, excepciones autorizadas y propios de la sucursal.` : "Procedimientos, protocolos, instructivos, estándares y listas, con versiones y aprobación. Seleccione una sucursal para ver su conjunto efectivo."}
        actions={can(ctx, "procedures:create") ? <FormDialog wide title="Nuevo procedimiento" triggerLabel="Nuevo procedimiento" action={saveProcedureAction} fields={procedureFields({ branches: bopts, users: uopts, departments: dopts, positions: popts })} redirectTo="/procedimientos/" redirectWithId defaultValues={{ kind: "PROCEDURE", frequency: "OCCASIONAL", branchId: defaultBranchValue(ctx, "procedures:create") }} /> : null} />
      <Card>
        <ListFilters filters={[{ name: "q", label: "Clave o nombre", type: "search" }, { name: "departamento", label: "Departamento", type: "select", options: dopts }, ...(canManage ? [{ name: "estado", label: "Estado", type: "select" as const, options: options("ProcedureStatus") }] : [])]} />
        <DataTable rows={rows} rowHref={(p) => `/procedimientos/${p.id}`} empty={<EmptyState title="Sin procedimientos" description="Documente cómo deben realizarse las actividades: objetivo, alcance, pasos, responsables y evidencias." />} columns={[
          { key: "c", header: "Clave", cell: (p) => p.code }, { key: "t", header: "Procedimiento", cell: (p) => p.title }, { key: "k", header: "Tipo", cell: (p) => label("ProcedureKind", p.kind) },
          { key: "a", header: "Asignado a", cell: (p) => [p.department?.name, p.position?.title].filter(Boolean).join(" · ") || "—" },
          { key: "h", header: "Herencia", cell: (p) => <Badge tone={tone("Inheritance", p.inheritance)}>{label("Inheritance", p.inheritance)}{p.branchId ? ` · ${branchLabel(bmap, p.branchId)}` : ""}</Badge> },
          { key: "v", header: "Versión", align: "right", cell: (p) => `v${p.currentVersion}` }, { key: "s", header: "Estado", cell: (p) => <StatusBadge group="ProcedureStatus" value={p.status} /> },
        ]} />
      </Card>
    </div>
  );
}
