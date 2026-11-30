import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, DataTable } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { Badge } from "@/components/ui";
import { saveSupplierAction, addSupplierContactAction, evaluateSupplierAction, addQuoteAction } from "@/app/actions/operations";
import { branchOptions, branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { formatMXN, sum } from "@/lib/money";
import { formValues } from "@/lib/form-values";
import { supplierFields, quoteFields } from "../fields";

export default async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("suppliers:view");
  const { id } = await params;
  const s = await db.supplier.findFirst({ where: { id, organizationId: ctx.orgId }, include: { contacts: true, quotes: { orderBy: { quoteDate: "desc" }, include: { request: true } }, evaluations: { orderBy: { createdAt: "desc" } } } });
  if (!s || !canRead(ctx, "suppliers:view", s.branchId, true)) notFound();
  const [bopts, bmap, umap, spend] = await Promise.all([
    branchOptions(ctx, "suppliers:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userNameMap(ctx.orgId),
    can(ctx, "finance:view") ? db.financialTransaction.findMany({ where: { supplierId: s.id, status: "APPROVED", kind: "EXPENSE" }, select: { total: true } }) : Promise.resolve(null),
  ]);
  const fields = supplierFields(bopts);
  const canEdit = can(ctx, "suppliers:edit", s.branchId);
  const avg = (k: "quality" | "punctuality" | "price" | "service") => (s.evaluations.length ? (s.evaluations.reduce((t, e) => t + e[k], 0) / s.evaluations.length).toFixed(1) : "—");
  const scoreOpts = ["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v }));
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/proveedores", label: "Proveedores" }} title={s.name} description={`${s.legalName ?? ""}${s.rfc ? ` · RFC ${s.rfc}` : ""} · ${branchLabel(bmap, s.branchId)}`}
        actions={<>
          {s.isActive ? <Badge tone="positive">Activo</Badge> : <Badge>Inactivo</Badge>}
          {canEdit && <FormDialog wide title="Editar proveedor" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveSupplierAction} hidden={{ id: s.id }} fields={fields} defaultValues={formValues(s, fields, { branchId: s.branchId ?? "CORPORATE" })} />}
          {can(ctx, "suppliers:create") && <FormDialog wide title="Registrar cotización" triggerLabel="Cotización" action={addQuoteAction} fields={quoteFields([{ value: s.id, label: s.name }])} defaultValues={{ supplierId: s.id, quoteDate: new Date().toISOString().slice(0, 10), taxAmount: "0.00" }} />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Información comercial"><DetailList items={[
            { label: "Contacto", value: s.contactName }, { label: "Teléfono", value: s.phone }, { label: "Correo", value: s.email }, { label: "Sitio web", value: s.website },
            { label: "Condiciones de pago", value: s.paymentTerms }, { label: "Días de crédito", value: s.creditDays },
            ...(spend ? [{ label: "Gasto aprobado registrado", value: formatMXN(sum(spend.map((t) => t.total))) }] : []),
            { label: "Dirección", value: s.address, full: true }, { label: "Productos o servicios (referencia)", value: <span className="prose-content">{s.offerings}</span>, full: true },
            { label: "Notas", value: <span className="prose-content">{s.notes}</span>, full: true },
          ]} /></Section>
          <Section title="Cotizaciones" flush>
            <DataTable rows={s.quotes} empty={<p className="px-5 py-4 text-sm text-muted">Sin cotizaciones.</p>} columns={[
              { key: "d", header: "Fecha", cell: (q) => formatDate(q.quoteDate) }, { key: "f", header: "Folio", cell: (q) => q.quoteNumber ?? "—" },
              { key: "r", header: "Solicitud", cell: (q) => (q.request ? <Link className="text-brand hover:underline" href={`/proveedores/cotizaciones/${q.request.id}`}>{q.request.title}</Link> : "Directa") },
              { key: "v", header: "Vigencia", cell: (q) => formatDate(q.validUntil) }, { key: "t", header: "Total", align: "right", cell: (q) => formatMXN(q.total) },
            ]} />
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Supplier" entityId={s.id} />
        </div>
        <div className="space-y-6">
          <Section title="Contactos" actions={canEdit ? <FormDialog title="Nuevo contacto" triggerLabel="Agregar" triggerSize="sm" columns={1} action={addSupplierContactAction} hidden={{ supplierId: s.id }} fields={[{ name: "name", label: "Nombre", required: true }, { name: "role", label: "Puesto" }, { name: "phone", label: "Teléfono", type: "tel" }, { name: "email", label: "Correo", type: "email" }]} /> : null}>
            {s.contacts.length === 0 ? <p className="text-sm text-muted">Sin contactos adicionales.</p> : <ul className="space-y-2 text-sm">{s.contacts.map((c) => <li key={c.id}><p className="font-medium">{c.name} <span className="text-xs text-muted">{c.role}</span></p><p className="text-xs text-muted">{[c.phone, c.email].filter(Boolean).join(" · ")}</p></li>)}</ul>}
          </Section>
          <Section title="Evaluación" actions={canEdit ? <FormDialog title="Evaluar proveedor" triggerLabel="Evaluar" triggerSize="sm" action={evaluateSupplierAction} hidden={{ supplierId: s.id }} fields={[{ name: "quality", label: "Calidad", type: "select", options: scoreOpts, required: true }, { name: "punctuality", label: "Puntualidad", type: "select", options: scoreOpts, required: true }, { name: "price", label: "Precio", type: "select", options: scoreOpts, required: true }, { name: "service", label: "Servicio", type: "select", options: scoreOpts, required: true }, { name: "comments", label: "Comentarios", type: "textarea" }]} /> : null}>
            <DetailList columns={2} items={[{ label: "Calidad", value: avg("quality") }, { label: "Puntualidad", value: avg("punctuality") }, { label: "Precio", value: avg("price") }, { label: "Servicio", value: avg("service") }]} />
            <ul className="mt-4 space-y-2 text-xs text-muted">{s.evaluations.slice(0, 5).map((e) => <li key={e.id}>{formatDate(e.createdAt)} · {e.evaluatorUserId ? umap.get(e.evaluatorUserId) : ""}{e.comments ? ` · ${e.comments}` : ""}</li>)}</ul>
          </Section>
          <Section title="Historial"><HistoryPanel entityType="Supplier" entityId={s.id} orgId={ctx.orgId} /></Section>
        </div>
      </div>
    </div>
  );
}
