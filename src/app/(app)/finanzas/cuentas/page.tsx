import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, StatCard, Pagination, listParams } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { createObligationAction, registerPaymentAction, cancelObligationAction } from "@/app/actions/finance";
import { financeScope } from "@/modules/finance/service";
import { branchNameMap, branchLabel, branchOptions, defaultBranchValue, supplierOptions } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, dec, sum } from "@/lib/money";
import { options } from "@/lib/labels";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Cuentas por pagar y cobrar" };

export default async function ObligationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance:view");
  const p = listParams(await searchParams, { sort: "dueDate", dir: "asc" });
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const scope = financeScope(ctx) as Prisma.FinancialObligationWhereInput;
  const where: Prisma.FinancialObligationWhereInput = {
    organizationId: ctx.orgId, ...scope,
    ...(p.get("tipo") ? { direction: p.get("tipo") as "PAYABLE" } : {}),
    ...(p.get("estado") ? { status: p.get("estado") as "PENDING" } : { status: { in: ["PENDING", "PARTIAL"] } }),
    ...(p.get("vencidas") ? { dueDate: { lt: today } } : {}),
    ...(p.q ? { OR: [{ counterpartyName: { contains: p.q, mode: "insensitive" } }, { concept: { contains: p.q, mode: "insensitive" } }] } : {}),
  };
  const [rows, total, open, accounts, bopts, bmap, sopts] = await Promise.all([
    db.financialObligation.findMany({ where, orderBy: { dueDate: p.dir }, skip: p.skip, take: p.pageSize, include: { payments: true } }),
    db.financialObligation.count({ where }),
    db.financialObligation.findMany({ where: { organizationId: ctx.orgId, ...scope, status: { in: ["PENDING", "PARTIAL"] } }, select: { direction: true, totalAmount: true, paidAmount: true, dueDate: true } }),
    db.financialAccount.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, orderBy: { name: "asc" } }),
    branchOptions(ctx, "finance:create", { includeCorporate: true }),
    branchNameMap(ctx.orgId),
    supplierOptions(ctx.orgId),
  ]);
  const bal = (o: { totalAmount: Prisma.Decimal; paidAmount: Prisma.Decimal }) => dec(o.totalAmount).minus(dec(o.paidAmount));
  const payable = sum(open.filter((o) => o.direction === "PAYABLE").map(bal));
  const receivable = sum(open.filter((o) => o.direction === "RECEIVABLE").map(bal));
  const overdue = sum(open.filter((o) => o.dueDate < today && o.direction === "PAYABLE").map(bal));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Por pagar (saldo)" value={formatMXN(payable)} tone="negative" />
        <StatCard label="Por cobrar (saldo)" value={formatMXN(receivable)} tone="positive" />
        <StatCard label="Por pagar vencido" value={formatMXN(overdue)} tone={overdue.isZero() ? "neutral" : "warning"} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="max-w-3xl text-sm text-muted">Las operaciones a crédito generan cuentas automáticamente al aprobarse. Registre aquí saldos previos o préstamos (sin efecto en resultados). Los pagos son movimientos de efectivo, no gastos.</p>
          {can(ctx, "finance:create") && (
            <FormDialog title="Registrar cuenta por pagar/cobrar" triggerLabel="Nueva cuenta" action={createObligationAction}
              defaultValues={{ direction: "PAYABLE", branchId: defaultBranchValue(ctx, "finance:create"), issueDate: new Date().toISOString().slice(0, 10) }}
              fields={[
                { name: "direction", label: "Tipo", type: "select", options: options("ObligationDirection"), required: true },
                { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true },
                { name: "counterpartyName", label: "Acreedor / deudor", required: true },
                { name: "supplierId", label: "Proveedor (si aplica)", type: "select", options: sopts, emptyLabel: "—" },
                { name: "concept", label: "Concepto", required: true, full: true },
                { name: "documentNumber", label: "Documento / folio" },
                { name: "totalAmount", label: "Importe", type: "money", required: true },
                { name: "issueDate", label: "Emisión", type: "date", required: true },
                { name: "dueDate", label: "Vencimiento", type: "date", required: true },
                { name: "notes", label: "Notas", type: "textarea" },
              ]} />
          )}
        </div>
        <ListFilters filters={[
          { name: "q", label: "Contraparte o concepto", type: "search" },
          { name: "tipo", label: "Tipo", type: "select", options: options("ObligationDirection") },
          { name: "estado", label: "Estado", type: "select", options: options("ObligationStatus") },
          { name: "vencidas", label: "Vencimiento", type: "select", options: [{ value: "1", label: "Solo vencidas" }] },
        ]} />
        <DataTable rows={rows} empty={<EmptyState title="Sin cuentas abiertas" />} columns={[
          { key: "d", header: "Tipo", cell: (o) => <StatusBadge group="ObligationDirection" value={o.direction} /> },
          { key: "c", header: "Contraparte", cell: (o) => <div><p className="font-medium">{o.counterpartyName}</p><p className="text-xs text-muted">{o.concept}</p></div> },
          { key: "b", header: "Sucursal", cell: (o) => branchLabel(bmap, o.branchId) },
          { key: "e", header: "Emisión", cell: (o) => formatDate(o.issueDate) },
          { key: "v", header: "Vencimiento", cell: (o) => <span className={o.dueDate < today && ["PENDING", "PARTIAL"].includes(o.status) ? "font-medium text-negative" : ""}>{formatDate(o.dueDate)}</span> },
          { key: "t", header: "Importe", align: "right", cell: (o) => formatMXN(o.totalAmount) },
          { key: "p", header: "Pagado", align: "right", cell: (o) => formatMXN(o.paidAmount) },
          { key: "s", header: "Saldo", align: "right", cell: (o) => <strong>{formatMXN(bal(o))}</strong> },
          { key: "st", header: "Estado", cell: (o) => <StatusBadge group="ObligationStatus" value={o.status} /> },
          {
            key: "a", header: "", cell: (o) => ["PENDING", "PARTIAL"].includes(o.status) && can(ctx, "finance:create", o.branchId) ? (
              <div className="flex gap-1">
                <FormDialog title={o.direction === "PAYABLE" ? "Registrar pago" : "Registrar cobro"} description={`Saldo pendiente: ${formatMXN(bal(o))}`} triggerLabel={o.direction === "PAYABLE" ? "Pagar" : "Cobrar"} triggerIcon="none" triggerSize="sm" action={registerPaymentAction}
                  hidden={{ obligationId: o.id }} defaultValues={{ date: new Date().toISOString().slice(0, 10), amount: bal(o).toFixed(2), paymentMethod: "TRANSFER" }}
                  fields={[
                    { name: "date", label: "Fecha", type: "date", required: true }, { name: "amount", label: "Importe", type: "money", required: true },
                    { name: "accountId", label: "Cuenta de dinero", type: "select", required: true, options: accounts.filter((a) => !a.branchId || a.branchId === o.branchId).map((a) => ({ value: a.id, label: a.name })) },
                    { name: "paymentMethod", label: "Medio", type: "select", options: options("PaymentMethod"), required: true }, { name: "notes", label: "Notas", full: true },
                  ]} />
                {!o.originTransactionId && o.payments.length === 0 && can(ctx, "finance:approve", o.branchId) && <ConfirmAction action={cancelObligationAction} payload={{ id: o.id }} label="Cancelar" variant="ghost" title="Cancelar cuenta" message="La cuenta quedará cancelada (se conserva en el historial)." reason reasonRequired />}
              </div>
            ) : null,
          },
        ]} />
        <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
      </Card>
    </div>
  );
}
