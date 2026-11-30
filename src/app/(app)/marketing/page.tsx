import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveCampaignAction } from "@/app/actions/content";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, sum } from "@/lib/money";
import { options, label } from "@/lib/labels";
import { campaignFields } from "./fields";

export const metadata = { title: "Marketing" };

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("marketing:view");
  const sp = await searchParams;
  const [rows, bopts, bmap, uopts, umap] = await Promise.all([
    db.campaign.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "marketing:view", { corporateVisible: true }), ...(sp.estado ? { status: sp.estado as "ACTIVE" } : {}) }, orderBy: { startDate: "desc" }, include: { transactions: { where: { status: "APPROVED" }, select: { total: true } } } }),
    branchOptions(ctx, "marketing:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">El gasto real se calcula con los movimientos de Finanzas vinculados a cada campaña.</p>
        {can(ctx, "marketing:create") && <FormDialog wide title="Nueva campaña" triggerLabel="Nueva campaña" action={saveCampaignAction} fields={campaignFields({ branches: bopts, users: uopts })} redirectTo="/marketing/" redirectWithId defaultValues={{ type: "CAMPAIGN", status: "PLANNED", budget: "0.00", branchId: defaultBranchValue(ctx, "marketing:create") }} />}
      </div>
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("CampaignStatus") }]} />
      <DataTable rows={rows} rowHref={(c) => `/marketing/${c.id}`} empty={<EmptyState title="Sin campañas" />} columns={[
        { key: "n", header: "Campaña", cell: (c) => c.name }, { key: "t", header: "Tipo", cell: (c) => label("CampaignType", c.type) },
        { key: "f", header: "Periodo", cell: (c) => `${formatDate(c.startDate)} – ${formatDate(c.endDate)}` }, { key: "o", header: "Responsable", cell: (c) => (c.ownerUserId ? umap.get(c.ownerUserId) : "—") },
        { key: "b", header: "Presupuesto", align: "right", cell: (c) => formatMXN(c.budget) }, { key: "g", header: "Gasto real", align: "right", cell: (c) => formatMXN(sum(c.transactions.map((t) => t.total))) },
        { key: "s", header: "Ámbito", cell: (c) => branchLabel(bmap, c.branchId) }, { key: "st", header: "Estado", cell: (c) => <StatusBadge group="CampaignStatus" value={c.status} /> },
      ]} />
    </Card>
  );
}
