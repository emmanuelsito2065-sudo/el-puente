import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveQuoteRequestAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";

export const metadata = { title: "Solicitudes de cotización" };

export default async function QuoteRequestsPage() {
  const ctx = await requirePage("suppliers:view");
  const [rows, bopts, bmap] = await Promise.all([
    db.quoteRequest.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "suppliers:view", { corporateVisible: true }) }, orderBy: { createdAt: "desc" }, include: { _count: { select: { quotes: true } } } }),
    branchOptions(ctx, "suppliers:create", { includeCorporate: true }), branchNameMap(ctx.orgId),
  ]);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Registre una necesidad de compra administrativa o servicio, reciba cotizaciones y compárelas antes de decidir.</p>
        {can(ctx, "suppliers:create") && <FormDialog title="Nueva solicitud de cotización" triggerLabel="Nueva solicitud" action={saveQuoteRequestAction} redirectTo="/proveedores/cotizaciones/" redirectWithId defaultValues={{ branchId: defaultBranchValue(ctx, "suppliers:create") }}
          fields={[{ name: "title", label: "¿Qué se necesita?", required: true, full: true }, { name: "neededBy", label: "Fecha requerida", type: "date" }, { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true }, { name: "description", label: "Especificaciones", type: "textarea" }]} />}
      </div>
      <DataTable rows={rows} rowHref={(r) => `/proveedores/cotizaciones/${r.id}`} empty={<EmptyState title="Sin solicitudes" />} columns={[
        { key: "t", header: "Solicitud", cell: (r) => r.title }, { key: "n", header: "Requerida", cell: (r) => formatDate(r.neededBy) },
        { key: "b", header: "Ámbito", cell: (r) => branchLabel(bmap, r.branchId) }, { key: "q", header: "Cotizaciones", align: "right", cell: (r) => r._count.quotes },
        { key: "s", header: "Estado", cell: (r) => <StatusBadge group="QuoteRequestStatus" value={r.status} /> },
      ]} />
    </Card>
  );
}
