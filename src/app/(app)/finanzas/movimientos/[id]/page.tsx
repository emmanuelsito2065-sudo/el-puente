import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { TransactionFormDialog } from "../../transaction-form";
import { approveTransactionAction, rejectTransactionAction, reverseTransactionAction, submitDraftAction, saveTransactionAction } from "@/app/actions/finance";
import { financeFormData } from "@/modules/finance/queries";
import { branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label } from "@/lib/labels";

export default async function TransactionDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("finance:view");
  const { id } = await params;
  const t = await db.financialTransaction.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { lines: { include: { category: true, taxConfiguration: true } }, account: true, counterAccount: true, supplier: true, campaign: true, reverses: true, reversedBy: true, obligation: true, obligationPayment: { include: { obligation: true } } },
  });
  if (!t || !can(ctx, "finance:view", t.branchId)) notFound();
  const [bmap, umap] = await Promise.all([branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const isCreator = t.createdById === ctx.user.id;
  const editable = ["DRAFT", "REJECTED"].includes(t.status) && (isCreator || can(ctx, "finance:edit", t.branchId));
  const formData = editable ? await financeFormData(ctx) : null;
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/finanzas/movimientos", label: "Movimientos" }}
        title={`Folio #${t.folio} · ${t.concept}`}
        description={`${label("TransactionKind", t.kind)} · ${branchLabel(bmap, t.branchId)} · ${formatDate(t.date)}`}
        actions={
          <>
            <StatusBadge group="TransactionStatus" value={t.status} />
            {editable && formData && (
              <TransactionFormDialog action={saveTransactionAction} triggerLabel="Editar" title="Editar movimiento" triggerVariant="secondary" {...formData}
                defaults={{
                  id: t.id, kind: t.kind, branchId: t.branchId ?? "CORPORATE", date: t.date.toISOString().slice(0, 10), concept: t.concept, description: t.description ?? "", settlement: t.settlement,
                  dueDate: t.dueDate?.toISOString().slice(0, 10) ?? "", accountId: t.accountId ?? "", counterAccountId: t.counterAccountId ?? "", paymentMethod: t.paymentMethod ?? "TRANSFER",
                  counterpartyName: t.counterpartyName ?? "", supplierId: t.supplierId ?? "", campaignId: t.campaignId ?? "", hasInvoice: t.hasInvoice, invoiceUuid: t.invoiceUuid ?? "",
                  responsibleName: t.responsibleName ?? "", notes: t.notes ?? "", isAdjustment: t.isAdjustment, adjustsPeriod: t.adjustsPeriod ?? "",
                  lines: t.lines.map((l) => ({ categoryId: l.categoryId ?? "", description: l.description ?? "", amount: (l.taxIncluded ? l.total : l.base).toFixed(2), taxConfigurationId: l.taxConfigurationId ?? "", taxIncluded: l.taxIncluded, taxCreditable: l.taxCreditable })),
                }} />
            )}
            {editable && <ConfirmAction action={submitDraftAction} payload={{ id: t.id }} label="Enviar" variant="primary" title="Enviar movimiento" message="Si el total supera el umbral de aprobación quedará pendiente; de lo contrario se aprobará." />}
            {t.status === "PENDING_APPROVAL" && can(ctx, "finance:approve", t.branchId) && !isCreator && (
              <ConfirmAction action={approveTransactionAction} payload={{ id: t.id }} label="Aprobar" variant="primary" title="Aprobar movimiento" message={`Aprobará el folio #${t.folio} por ${formatMXN(t.total)}. Una vez aprobado no podrá modificarse; solo revertirse.`} reason />
            )}
            {t.status === "PENDING_APPROVAL" && can(ctx, "finance:reject", t.branchId) && !isCreator && (
              <ConfirmAction action={rejectTransactionAction} payload={{ id: t.id }} label="Rechazar" variant="ghost" title="Rechazar movimiento" message="El movimiento regresará a quien lo registró para su corrección." reason reasonRequired />
            )}
            {t.status === "PENDING_APPROVAL" && isCreator && <span className="text-xs text-muted">Debe aprobarlo otro usuario.</span>}
            {t.status === "APPROVED" && !t.isReversal && !t.reversedBy && can(ctx, "finance:reverse", t.branchId) && (
              <ConfirmAction action={reverseTransactionAction} payload={{ id: t.id }} label="Revertir" variant="danger" title="Registrar reverso" message="Se creará un movimiento espejo con importes negativos fechado hoy. El original se conserva sin cambios." reason reasonRequired reasonLabel="Motivo del reverso" />
            )}
          </>
        }
      />
      {t.status === "REJECTED" && t.rejectionReason && <div className="rounded-md border border-negative/30 bg-negative-soft px-4 py-3 text-sm text-negative">Rechazado: {t.rejectionReason}</div>}
      {t.reversedBy && <div className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">Este movimiento fue revertido por el <Link className="underline" href={`/finanzas/movimientos/${t.reversedBy.id}`}>folio #{t.reversedBy.folio}</Link>.</div>}
      {t.reverses && <div className="rounded-md border border-border bg-white px-4 py-3 text-sm">Reverso del <Link className="text-brand underline" href={`/finanzas/movimientos/${t.reverses.id}`}>folio #{t.reverses.folio}</Link>.</div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Importes">
            <div className="grid grid-cols-3 gap-4">
              <div><p className="text-xs uppercase text-muted">Subtotal</p><p className="text-lg font-semibold tabular-nums">{formatMXN(t.subtotal)}</p></div>
              <div><p className="text-xs uppercase text-muted">IVA</p><p className="text-lg font-semibold tabular-nums">{formatMXN(t.taxAmount)}</p></div>
              <div><p className="text-xs uppercase text-muted">Total</p><p className="text-lg font-semibold tabular-nums text-brand">{formatMXN(t.total)}</p></div>
            </div>
          </Section>
          <Section title="Partidas" flush>
            <DataTable rows={t.lines} empty={null} columns={[
              { key: "c", header: "Categoría", cell: (l) => l.category ? `${l.category.name}` : "—" },
              { key: "d", header: "Descripción", cell: (l) => l.description ?? "—" },
              { key: "t", header: "IVA", cell: (l) => `${l.taxConfiguration?.name ?? label("TaxTreatment", l.taxTreatment)}${l.taxCreditable ? " · acreditable" : ""}` },
              { key: "b", header: "Base", align: "right", cell: (l) => formatMXN(l.base) },
              { key: "i", header: "IVA", align: "right", cell: (l) => formatMXN(l.taxAmount) },
              { key: "tt", header: "Total", align: "right", cell: (l) => formatMXN(l.total) },
            ]} />
          </Section>
          <Section title="Detalle">
            <DetailList items={[
              { label: "Liquidación", value: label("Settlement", t.settlement) },
              { label: "Vencimiento", value: t.dueDate ? formatDate(t.dueDate) : null },
              { label: "Afecta efectivo", value: t.affectsCash ? "Sí" : "No (a crédito)" },
              { label: "Cuenta", value: t.account?.name },
              ...(t.counterAccount ? [{ label: "Cuenta destino", value: t.counterAccount.name }] : []),
              { label: "Medio de pago", value: label("PaymentMethod", t.paymentMethod) },
              { label: "Contraparte", value: t.counterpartyName },
              { label: "Proveedor", value: t.supplier ? <Link className="text-brand hover:underline" href={`/proveedores/${t.supplier.id}`}>{t.supplier.name}</Link> : null },
              { label: "Campaña", value: t.campaign?.name },
              { label: "Comprobante fiscal", value: t.hasInvoice ? `Sí${t.invoiceUuid ? ` · ${t.invoiceUuid}` : ""}` : "No" },
              { label: "Responsable", value: t.responsibleName },
              ...(t.isAdjustment ? [{ label: "Ajuste del periodo", value: t.adjustsPeriod }] : []),
              { label: "Cuenta por pagar/cobrar", value: t.obligation ? <Link className="text-brand hover:underline" href="/finanzas/cuentas">{label("ObligationDirection", t.obligation.direction)} · {label("ObligationStatus", t.obligation.status)}</Link> : null },
              ...(t.obligationPayment ? [{ label: "Liquida", value: t.obligationPayment.obligation.concept }] : []),
              { label: "Descripción", value: t.description, full: true },
              { label: "Observaciones", value: t.notes, full: true },
            ]} />
          </Section>
          <LinkedDocuments ctx={ctx} entityType="FinancialTransaction" entityId={t.id} title="Comprobantes y documentos" />
        </div>
        <div className="space-y-6">
          <Section title="Control">
            <DetailList columns={1} items={[
              { label: "Registró", value: `${umap.get(t.createdById) ?? ""} · ${formatDateTime(t.createdAt)}` },
              { label: "Aprobación", value: t.approvedAt ? `${t.approvedById ? umap.get(t.approvedById) : "Automática (bajo el umbral configurado)"} · ${formatDateTime(t.approvedAt)}` : "Pendiente" },
            ]} />
          </Section>
          <Section title="Historial"><HistoryPanel entityType="FinancialTransaction" entityId={t.id} orgId={ctx.orgId} /></Section>
        </div>
      </div>
    </div>
  );
}
