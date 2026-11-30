import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, StatusBadge, EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { Badge } from "@/components/ui";
import { addQuoteAction, awardQuoteAction, setRequestStatusAction } from "@/app/actions/operations";
import { branchNameMap, branchLabel, supplierOptions } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, dec } from "@/lib/money";
import { quoteFields } from "../../fields";

export default async function QuoteRequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("suppliers:view");
  const { id } = await params;
  const r = await db.quoteRequest.findFirst({ where: { id, organizationId: ctx.orgId }, include: { quotes: { include: { supplier: { include: { evaluations: true } } }, orderBy: { total: "asc" } } } });
  if (!r || !canRead(ctx, "suppliers:view", r.branchId, true)) notFound();
  const [bmap, sopts] = await Promise.all([branchNameMap(ctx.orgId), supplierOptions(ctx.orgId)]);
  const open = r.status === "OPEN" || r.status === "EVALUATING";
  const min = r.quotes.length ? r.quotes.reduce((m, q) => (dec(q.total).lt(m) ? dec(q.total) : m), dec(r.quotes[0]!.total)) : null;
  const fastest = r.quotes.filter((q) => q.deliveryDays !== null).sort((a, b) => a.deliveryDays! - b.deliveryDays!)[0]?.id;
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/proveedores/cotizaciones", label: "Solicitudes" }} title={r.title} description={`${branchLabel(bmap, r.branchId)}${r.neededBy ? ` · requerida para ${formatDate(r.neededBy)}` : ""}`}
        actions={<>
          <StatusBadge group="QuoteRequestStatus" value={r.status} />
          {open && can(ctx, "suppliers:create", r.branchId) && <FormDialog wide title="Agregar cotización" triggerLabel="Agregar cotización" action={addQuoteAction} hidden={{ requestId: r.id }} fields={quoteFields(sopts)} defaultValues={{ quoteDate: new Date().toISOString().slice(0, 10), taxAmount: "0.00" }} />}
          {open && can(ctx, "suppliers:edit", r.branchId) && <ConfirmAction action={setRequestStatusAction} payload={{ id: r.id, status: "CANCELLED" }} label="Cancelar" variant="ghost" title="Cancelar solicitud" message="La solicitud se cerrará sin adjudicar." reason />}
        </>} />
      {r.description && <Section title="Especificaciones"><p className="prose-content">{r.description}</p></Section>}
      <Section title="Comparación de propuestas" description="Ordenadas por total. La decisión considera precio, tiempo de entrega, condiciones y evaluación del proveedor; debe justificarse." flush>
        {r.quotes.length === 0 ? <EmptyState title="Aún no hay cotizaciones" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-canvas/60 text-xs uppercase text-muted"><th className="px-4 py-2 text-left">Proveedor</th><th className="px-4 py-2 text-right">Subtotal</th><th className="px-4 py-2 text-right">IVA</th><th className="px-4 py-2 text-right">Total</th><th className="px-4 py-2 text-right">Diferencia</th><th className="px-4 py-2">Entrega</th><th className="px-4 py-2">Condiciones</th><th className="px-4 py-2">Vigencia</th><th className="px-4 py-2">Evaluación</th><th /></tr></thead>
              <tbody>
                {r.quotes.map((q) => {
                  const ev = q.supplier.evaluations;
                  const rating = ev.length ? (ev.reduce((t, e) => t + (e.quality + e.punctuality + e.price + e.service) / 4, 0) / ev.length).toFixed(1) : "—";
                  const diff = min ? dec(q.total).minus(min) : dec(0);
                  return (
                    <tr key={q.id} className={`border-b border-border ${r.awardedQuoteId === q.id ? "bg-positive-soft" : ""}`}>
                      <td className="px-4 py-2"><Link className="font-medium hover:text-brand" href={`/proveedores/${q.supplierId}`}>{q.supplier.name}</Link>{q.quoteNumber && <p className="text-xs text-muted">Folio {q.quoteNumber}</p>}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMXN(q.subtotal)}</td><td className="px-4 py-2 text-right tabular-nums">{formatMXN(q.taxAmount)}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatMXN(q.total)} {diff.isZero() && <Badge tone="positive">Menor</Badge>}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted">{diff.isZero() ? "—" : `+${formatMXN(diff, { suffix: false })}`}</td>
                      <td className="px-4 py-2">{q.deliveryDays !== null ? `${q.deliveryDays} días` : "—"} {fastest === q.id && <Badge tone="info">Más rápida</Badge>}</td>
                      <td className="px-4 py-2 text-xs">{q.paymentTerms}</td><td className="px-4 py-2 text-xs">{formatDate(q.validUntil)}</td><td className="px-4 py-2">{rating}</td>
                      <td className="px-4 py-2">{r.awardedQuoteId === q.id ? <Badge tone="positive">Adjudicada</Badge> : open && can(ctx, "suppliers:approve", r.branchId) ? <ConfirmAction action={awardQuoteAction} payload={{ requestId: r.id, quoteId: q.id }} label="Adjudicar" variant="primary" title="Adjudicar cotización" message={`Se seleccionará la propuesta de ${q.supplier.name} por ${formatMXN(q.total)}.`} reason reasonRequired reasonLabel="Justificación de la selección" /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {r.awardReason && <Section title="Justificación de la adjudicación"><p className="text-sm">{r.awardReason}</p></Section>}
      <Section title="Historial"><HistoryPanel entityType="QuoteRequest" entityId={r.id} orgId={ctx.orgId} /></Section>
    </div>
  );
}
