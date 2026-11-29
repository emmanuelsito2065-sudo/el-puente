import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveBonusPlanAction } from "@/app/actions/performance";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { planFields } from "./fields";

export const metadata = { title: "Bonos" };


export default async function BonusPlansPage() {
  const ctx = await requirePage("bonuses:view");
  const [plans, bopts, bmap] = await Promise.all([
    db.bonusPlan.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "bonuses:view", { corporateVisible: true }) }, orderBy: { periodStart: "desc" }, include: { _count: { select: { rules: true, awards: true } } } }),
    branchOptions(ctx, "bonuses:create", { includeCorporate: true }), branchNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Configure reglas, metas y ponderaciones. Los bonos calculados requieren aprobación de otro usuario antes de pagarse.</p>
        {can(ctx, "bonuses:create") && <FormDialog wide title="Nuevo plan de bonos" triggerLabel="Nuevo plan" action={saveBonusPlanAction} fields={planFields(bopts)} redirectTo="/desempeno/bonos/" redirectWithId defaultValues={{ status: "DRAFT", minAchievement: "80", branchId: defaultBranchValue(ctx, "bonuses:create") }} />}
      </div>
      <DataTable rows={plans} rowHref={(p) => `/desempeno/bonos/${p.id}`} empty={<EmptyState title="Sin planes de bonos" />} columns={[
        { key: "n", header: "Plan", cell: (p) => p.name },
        { key: "b", header: "Ámbito", cell: (p) => branchLabel(bmap, p.branchId) },
        { key: "p", header: "Periodo", cell: (p) => `${formatDate(p.periodStart)} – ${formatDate(p.periodEnd)}` },
        { key: "m", header: "Base", align: "right", cell: (p) => formatMXN(p.baseAmount) },
        { key: "r", header: "Reglas", align: "right", cell: (p) => p._count.rules },
        { key: "a", header: "Bonos", align: "right", cell: (p) => p._count.awards },
        { key: "s", header: "Estado", cell: (p) => <StatusBadge group="BonusPlanStatus" value={p.status} /> },
      ]} />
    </Card>
  );
}
