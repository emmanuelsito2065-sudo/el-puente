"use client";
/**
 * Formulario de movimiento financiero con partidas múltiples.
 * El cálculo de IVA aquí es una vista previa; el servidor recalcula y valida todo.
 */
import * as React from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { computeTaxLine, formatMXN, totalsOf } from "@/lib/money";
import type { ActionResultLike } from "@/components/shared/entity-form";

type Opt = { value: string; label: string };
interface TaxOpt { id: string; name: string; treatment: "TAXED" | "ZERO_RATE" | "EXEMPT" | "NOT_SUBJECT"; rate: string }
interface Line { categoryId: string; description: string; amount: string; taxConfigurationId: string; taxIncluded: boolean; taxCreditable: boolean }
export interface TxFormValues {
  id?: string; kind: string; branchId: string; date: string; concept: string; description: string; settlement: string; dueDate: string; accountId: string; counterAccountId: string;
  paymentMethod: string; counterpartyName: string; supplierId: string; campaignId: string; hasInvoice: boolean; invoiceUuid: string; responsibleName: string; notes: string;
  isAdjustment: boolean; adjustsPeriod: string; lines: Line[];
}

const KIND_OPTS: Opt[] = [
  { value: "INCOME", label: "Ingreso" }, { value: "EXPENSE", label: "Gasto" }, { value: "TRANSFER", label: "Transferencia entre cuentas propias" },
  { value: "LOAN_RECEIVED", label: "Préstamo recibido (no es ingreso)" }, { value: "LOAN_REPAYMENT", label: "Pago de capital de préstamo (no es gasto)" },
  { value: "CAPITAL_CONTRIBUTION", label: "Aportación de socios" }, { value: "OWNER_WITHDRAWAL", label: "Retiro de socios" }, { value: "ASSET_PURCHASE", label: "Compra de activo fijo" },
  { value: "ADVANCE_RECEIVED", label: "Anticipo recibido" }, { value: "ADVANCE_PAID", label: "Anticipo otorgado" },
];

export function TransactionFormDialog({ action, triggerLabel = "Nuevo movimiento", title = "Registrar movimiento", defaults, branches, accounts, incomeCategories, expenseCategories, taxes, suppliers, campaigns, defaultTaxId, triggerVariant = "primary" }: {
  action: (i: never) => Promise<ActionResultLike>;
  triggerLabel?: string; title?: string; defaults: Partial<TxFormValues>; branches: Opt[]; accounts: (Opt & { branchId: string | null })[];
  incomeCategories: Opt[]; expenseCategories: Opt[]; taxes: TaxOpt[]; suppliers: Opt[]; campaigns: Opt[]; defaultTaxId?: string; triggerVariant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const emptyLine: Line = { categoryId: "", description: "", amount: "", taxConfigurationId: defaultTaxId ?? "", taxIncluded: true, taxCreditable: false };
  const form = useForm<TxFormValues>({
    defaultValues: {
      kind: "EXPENSE", settlement: "PAID", date: new Date().toISOString().slice(0, 10), concept: "", description: "", dueDate: "", accountId: "", counterAccountId: "", paymentMethod: "TRANSFER",
      counterpartyName: "", supplierId: "", campaignId: "", hasInvoice: false, invoiceUuid: "", responsibleName: "", notes: "", isAdjustment: false, adjustsPeriod: "", branchId: "", lines: [emptyLine], ...defaults,
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "lines" });
  const kind = useWatch({ control: form.control, name: "kind" });
  const settlement = useWatch({ control: form.control, name: "settlement" });
  const branchId = useWatch({ control: form.control, name: "branchId" });
  const lines = useWatch({ control: form.control, name: "lines" });
  const hasInvoice = useWatch({ control: form.control, name: "hasInvoice" });
  const isAdjustment = useWatch({ control: form.control, name: "isAdjustment" });
  const isPL = kind === "INCOME" || kind === "EXPENSE";
  const cash = !isPL || settlement === "PAID";
  const cats = kind === "INCOME" ? incomeCategories : expenseCategories;
  const accs = accounts.filter((a) => !a.branchId || a.branchId === (branchId === "CORPORATE" ? null : branchId) || (branchId === "CORPORATE" && !a.branchId));

  const preview = (lines ?? []).map((l) => {
    const t = taxes.find((x) => x.id === l.taxConfigurationId);
    try {
      return computeTaxLine({ amount: /^\d+(\.\d{1,2})?$/.test(l.amount) ? l.amount : "0", taxIncluded: l.taxIncluded, treatment: isPL && t ? t.treatment : "NOT_SUBJECT", rate: isPL && t ? t.rate : "0" });
    } catch {
      return computeTaxLine({ amount: "0", taxIncluded: true, treatment: "NOT_SUBJECT", rate: "0" });
    }
  });
  const totals = totalsOf(preview);

  async function submit(values: TxFormValues, submitFlag: boolean) {
    setError(null);
    const payload = { ...values, lines: isPL ? values.lines : values.lines.slice(0, 1), submit: submitFlag };
    const res = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)(payload);
    if (!res.ok) {
      setError(res.error);
      toast.error(res.error);
      return;
    }
    const st = (res.data as { status?: string } | undefined)?.status;
    toast.success(st === "PENDING_APPROVAL" ? "Movimiento registrado: pendiente de aprobación." : st === "DRAFT" ? "Borrador guardado." : "Movimiento registrado y aprobado.");
    setOpen(false);
    form.reset();
    const id = (res.data as { id?: string } | undefined)?.id;
    if (id && !values.id) router.push(`/finanzas/movimientos/${id}`);
    else router.refresh();
  }

  const reg = form.register;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant={triggerVariant}><Plus /> {triggerLabel}</Button></DialogTrigger>
      <DialogContent title={title} wide description="Los importes se calculan con precisión decimal. Solo ingresos y gastos afectan el estado de resultados.">
        <form className="space-y-5" onSubmit={form.handleSubmit((v) => submit(v, true))}>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="field-label" htmlFor="tx-kind">Tipo de movimiento *</label><Select id="tx-kind" {...reg("kind")}>{KIND_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>
            <div><label className="field-label" htmlFor="tx-branch">Sucursal / ámbito *</label><Select id="tx-branch" {...reg("branchId", { required: true })}><option value="">— Seleccione —</option>{branches.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>
            <div><label className="field-label" htmlFor="tx-date">Fecha *</label><Input id="tx-date" type="date" {...reg("date", { required: true })} /></div>
            <div className="sm:col-span-2"><label className="field-label" htmlFor="tx-concept">Concepto *</label><Input id="tx-concept" {...reg("concept", { required: true })} placeholder="P. ej. Pago de energía eléctrica octubre" /></div>
            <div><label className="field-label" htmlFor="tx-resp">Responsable</label><Input id="tx-resp" {...reg("responsibleName")} /></div>
            {isPL && <div><label className="field-label" htmlFor="tx-set">Liquidación</label><Select id="tx-set" {...reg("settlement")}><option value="PAID">Pagado / cobrado al momento</option><option value="CREDIT">A crédito (genera cuenta por {kind === "EXPENSE" ? "pagar" : "cobrar"})</option></Select></div>}
            {isPL && settlement === "CREDIT" && <div><label className="field-label" htmlFor="tx-due">Vencimiento *</label><Input id="tx-due" type="date" {...reg("dueDate")} /></div>}
            {cash && <div><label className="field-label" htmlFor="tx-acc">{kind === "TRANSFER" ? "Cuenta origen *" : "Cuenta de dinero *"}</label><Select id="tx-acc" {...reg("accountId")}><option value="">— Seleccione —</option>{accs.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
            {kind === "TRANSFER" && <div><label className="field-label" htmlFor="tx-acc2">Cuenta destino *</label><Select id="tx-acc2" {...reg("counterAccountId")}><option value="">— Seleccione —</option>{accs.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
            {cash && <div><label className="field-label" htmlFor="tx-pm">Medio de pago</label><Select id="tx-pm" {...reg("paymentMethod")}><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option><option value="CARD">Tarjeta</option><option value="CHECK">Cheque</option><option value="OTHER">Otro</option></Select></div>}
            <div><label className="field-label" htmlFor="tx-cp">Contraparte</label><Input id="tx-cp" {...reg("counterpartyName")} placeholder="Cliente, acreedor, banco…" /></div>
            {kind === "EXPENSE" && <div><label className="field-label" htmlFor="tx-sup">Proveedor</label><Select id="tx-sup" {...reg("supplierId")}><option value="">—</option>{suppliers.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
            {kind === "EXPENSE" && campaigns.length > 0 && <div><label className="field-label" htmlFor="tx-camp">Campaña de marketing</label><Select id="tx-camp" {...reg("campaignId")}><option value="">—</option>{campaigns.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
          </div>

          {isPL && (
            <div className="grid gap-4 rounded-md border border-border p-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...reg("hasInvoice")} className="h-4 w-4 accent-brand" /> Cuenta con comprobante fiscal (CFDI)</label>
              {hasInvoice && <div className="sm:col-span-2"><label className="field-label" htmlFor="tx-uuid">UUID del CFDI</label><Input id="tx-uuid" {...reg("invoiceUuid")} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" /></div>}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">{isPL ? "Partidas" : "Importe"}</p>{isPL && <Button type="button" variant="secondary" size="sm" onClick={() => append(emptyLine)}><Plus /> Partida</Button>}</div>
            <div className="space-y-3">
              {fields.slice(0, isPL ? fields.length : 1).map((f, i) => (
                <div key={f.id} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-12">
                  {isPL && <div className="sm:col-span-4"><label className="field-label text-xs" htmlFor={`l${i}c`}>Categoría *</label><Select id={`l${i}c`} {...reg(`lines.${i}.categoryId`)}><option value="">— Seleccione —</option>{cats.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>}
                  <div className={isPL ? "sm:col-span-3" : "sm:col-span-6"}><label className="field-label text-xs" htmlFor={`l${i}a`}>Importe *</label><Input id={`l${i}a`} inputMode="decimal" placeholder="0.00" {...reg(`lines.${i}.amount`, { required: true, pattern: /^\d{1,12}(\.\d{1,2})?$/ })} /></div>
                  {isPL && <div className="sm:col-span-3"><label className="field-label text-xs" htmlFor={`l${i}t`}>Tratamiento de IVA</label><Select id={`l${i}t`} {...reg(`lines.${i}.taxConfigurationId`)}><option value="">No objeto</option>{taxes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></div>}
                  {isPL && <div className="flex items-end justify-end sm:col-span-2">{fields.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label="Quitar partida"><Trash2 /></Button>}</div>}
                  <div className={isPL ? "sm:col-span-6" : "sm:col-span-6"}><label className="field-label text-xs" htmlFor={`l${i}d`}>Descripción</label><Input id={`l${i}d`} {...reg(`lines.${i}.description`)} /></div>
                  {isPL && (
                    <div className="flex flex-wrap items-center gap-4 text-xs sm:col-span-6">
                      <label className="flex items-center gap-1.5"><input type="checkbox" {...reg(`lines.${i}.taxIncluded`)} className="accent-brand" /> El importe incluye IVA</label>
                      {kind === "EXPENSE" && <label className="flex items-center gap-1.5"><input type="checkbox" {...reg(`lines.${i}.taxCreditable`)} className="accent-brand" /> IVA acreditable</label>}
                      <span className="ml-auto text-muted">Base {formatMXN(preview[i]?.base, { suffix: false })} · IVA {formatMXN(preview[i]?.taxAmount, { suffix: false })} · Total {formatMXN(preview[i]?.total, { suffix: false })}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 text-sm">
              <span>Subtotal: <strong>{formatMXN(totals.subtotal)}</strong></span>
              <span>IVA: <strong>{formatMXN(totals.taxAmount)}</strong></span>
              <span>Total: <strong className="text-brand">{formatMXN(totals.total)}</strong></span>
            </div>
            {isPL && <p className="mt-1 text-right text-xs text-muted">El cálculo de IVA es administrativo y estimado; no constituye una determinación fiscal.</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="field-label" htmlFor="tx-desc">Descripción</label><Textarea id="tx-desc" rows={2} {...reg("description")} /></div>
            <div><label className="field-label" htmlFor="tx-notes">Observaciones</label><Textarea id="tx-notes" rows={2} {...reg("notes")} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...reg("isAdjustment")} className="h-4 w-4 accent-brand" /> Es un ajuste que corrige un periodo cerrado</label>
            {isAdjustment && <div><label className="field-label" htmlFor="tx-adj">Periodo que corrige (AAAA-MM)</label><Input id="tx-adj" type="month" {...reg("adjustsPeriod")} /></div>}
          </div>

          {error && <p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={form.formState.isSubmitting} onClick={form.handleSubmit((v) => submit(v, false))}>Guardar borrador</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Loader2 className="animate-spin" />} Registrar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
