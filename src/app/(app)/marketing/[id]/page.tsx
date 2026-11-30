import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, StatCard, DataTable } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { saveCampaignAction } from "@/app/actions/content";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, sum, dec, pct, formatPct } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { label } from "@/lib/labels";
import { campaignFields } from "../fields";

export default async function CampaignDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("marketing:view");
  const { id } = await params;
  const c = await db.campaign.findFirst({ where: { id, organizationId: ctx.orgId }, include: { transactions: { where: { status: "APPROVED" }, orderBy: { date: "desc" } } } });
  if (!c || !canRead(ctx, "marketing:view", c.branchId, true)) notFound();
  const [bopts, bmap, uopts, umap] = await Promise.all([branchOptions(ctx, "marketing:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId)]);
  const fields = campaignFields({ branches: bopts, users: uopts });
  const spent = sum(c.transactions.map((t) => t.total));
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/marketing", label: "Campañas" }} title={c.name} description={`${label("CampaignType", c.type)} · ${formatDate(c.startDate)} – ${formatDate(c.endDate)} · ${branchLabel(bmap, c.branchId)}`}
        actions={<><StatusBadge group="CampaignStatus" value={c.status} />{can(ctx, "marketing:edit", c.branchId) && <FormDialog wide title="Editar campaña" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveCampaignAction} hidden={{ id: c.id }} fields={fields} defaultValues={formValues(c, fields, { branchId: c.branchId ?? "CORPORATE" })} />}</>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Presupuesto" value={formatMXN(c.budget)} />
        <StatCard label="Gasto real registrado" value={formatMXN(spent)} tone={spent.gt(dec(c.budget)) ? "negative" : "neutral"} />
        <StatCard label="Ejecución" value={formatPct(pct(spent, c.budget))} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Planeación"><DetailList items={[
            { label: "Responsable", value: c.ownerUserId ? umap.get(c.ownerUserId) : null }, { label: "Canales", value: c.channels.join(", ") },
            { label: "Objetivo", value: <span className="prose-content">{c.objective}</span>, full: true }, { label: "Público", value: <span className="prose-content">{c.audience}</span>, full: true },
            { label: "Mensaje", value: <span className="prose-content">{c.message}</span>, full: true }, { label: "Indicadores", value: <span className="prose-content">{c.kpis}</span>, full: true },
            { label: "Resultados", value: <span className="prose-content">{c.results}</span>, full: true },
          ]} /></Section>
          {can(ctx, "finance:view") && <Section title="Gastos vinculados (Finanzas)" flush>
            <DataTable rows={c.transactions} rowHref={(t) => `/finanzas/movimientos/${t.id}`} empty={<p className="px-5 py-4 text-sm text-muted">Sin gastos vinculados. Al registrar un gasto en Finanzas, seleccione esta campaña.</p>} columns={[
              { key: "f", header: "Folio", cell: (t) => `#${t.folio}` }, { key: "d", header: "Fecha", cell: (t) => formatDate(t.date) }, { key: "c", header: "Concepto", cell: (t) => t.concept }, { key: "t", header: "Total", align: "right", cell: (t) => formatMXN(t.total) },
            ]} />
          </Section>}
          <LinkedDocuments ctx={ctx} entityType="Campaign" entityId={c.id} title="Material publicitario y diseños" />
        </div>
        <Section title="Historial"><HistoryPanel entityType="Campaign" entityId={c.id} orgId={ctx.orgId} /><p className="mt-4 text-xs text-muted"><Link href="/calendario" className="text-brand hover:underline">Ver en el calendario</Link></p></Section>
      </div>
    </div>
  );
}
