import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Badge } from "@/components/ui";
import { Section, DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveAccountAction, saveCategoryAction, saveTaxConfigAction } from "@/app/actions/finance";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formatMXN, dec } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { label, options } from "@/lib/labels";
import { formValues } from "@/lib/form-values";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Cuentas y catálogos financieros" };

export default async function FinanceCatalogs() {
  const ctx = await requirePage("finance:view");
  const [accounts, cats, taxes, bopts, bmap] = await Promise.all([
    db.financialAccount.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.financialCategory.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ kind: "asc" }, { name: "asc" }], include: { _count: { select: { lines: true } } } }),
    db.taxConfiguration.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    branchOptions(ctx, "finance:manage", { includeCorporate: true }), branchNameMap(ctx.orgId),
  ]);
  const manage = can(ctx, "finance:manage");
  const corp = can(ctx, "finance:manage", null);
  const accFields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true }, { name: "type", label: "Tipo", type: "select", options: options("AccountType"), required: true },
    { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true }, { name: "bankName", label: "Banco" }, { name: "last4", label: "Últimos 4 dígitos" },
    { name: "openingBalance", label: "Saldo inicial", required: true, help: "Puede ser negativo (p. ej. tarjeta de crédito)." }, { name: "openingDate", label: "Fecha del saldo inicial", type: "date", required: true },
  ];
  const catFields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true }, { name: "kind", label: "Tipo", type: "select", options: options("CategoryKind"), required: true },
    { name: "statementGroup", label: "Rubro del estado de resultados", type: "select", options: options("StatementGroup"), required: true }, { name: "code", label: "Clave" },
    { name: "isActive", label: "Activa", type: "checkbox", placeholder: "Categoría activa" },
  ];
  const taxFields: FieldDef[] = [
    { name: "name", label: "Nombre", required: true }, { name: "treatment", label: "Tratamiento", type: "select", options: options("TaxTreatment"), required: true },
    { name: "ratePct", label: "Tasa (%)", required: true, help: "Solo aplica al tratamiento gravado. Ej.: 16 u 8." }, { name: "isActive", label: "Activa", type: "checkbox", placeholder: "Activa" }, { name: "notes", label: "Notas", type: "textarea" },
  ];
  return (
    <div className="space-y-6">
      <Section title="Cuentas de dinero" description="Caja, bancos y tarjetas. Las transferencias entre ellas no son ingresos ni gastos." flush
        actions={manage ? <FormDialog title="Nueva cuenta" triggerLabel="Nueva cuenta" triggerSize="sm" action={saveAccountAction} fields={accFields} defaultValues={{ type: "BANK", openingBalance: "0.00", openingDate: new Date().toISOString().slice(0, 10), branchId: defaultBranchValue(ctx, "finance:manage") }} /> : null}>
        <DataTable rows={accounts} empty={<EmptyState title="Sin cuentas" description="Registre al menos una cuenta (caja o banco) para capturar movimientos con efecto en efectivo." />} columns={[
          { key: "n", header: "Cuenta", cell: (a) => `${a.name}${a.last4 ? ` ••${a.last4}` : ""}` },
          { key: "t", header: "Tipo", cell: (a) => label("AccountType", a.type) },
          { key: "b", header: "Ámbito", cell: (a) => branchLabel(bmap, a.branchId) },
          { key: "o", header: "Saldo inicial", align: "right", cell: (a) => `${formatMXN(a.openingBalance)} al ${formatDate(a.openingDate)}` },
          { key: "x", header: "", cell: (a) => (can(ctx, "finance:manage", a.branchId) ? <FormDialog title="Editar cuenta" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveAccountAction} hidden={{ id: a.id }} fields={accFields} defaultValues={formValues(a, accFields, { branchId: a.branchId ?? "CORPORATE", openingBalance: a.openingBalance.toFixed(2) })} /> : null) },
        ]} />
      </Section>
      <Section title="Categorías financieras" description="Personalizables. Cambiar el nombre no altera los registros históricos; si una categoría ya tiene movimientos, su tipo y rubro quedan fijos." flush
        actions={corp ? <FormDialog title="Nueva categoría" triggerLabel="Nueva categoría" triggerSize="sm" action={saveCategoryAction} fields={catFields} defaultValues={{ kind: "EXPENSE", statementGroup: "OPERATING_EXPENSE", isActive: true }} /> : null}>
        <DataTable rows={cats} empty={null} columns={[
          { key: "n", header: "Categoría", cell: (c) => c.name },
          { key: "k", header: "Tipo", cell: (c) => <Badge tone={c.kind === "INCOME" ? "positive" : "negative"}>{label("CategoryKind", c.kind)}</Badge> },
          { key: "g", header: "Rubro", cell: (c) => label("StatementGroup", c.statementGroup) },
          { key: "u", header: "Partidas", align: "right", cell: (c) => c._count.lines },
          { key: "s", header: "Estado", cell: (c) => (c.isActive ? <Badge tone="positive">Activa</Badge> : <Badge>Inactiva</Badge>) },
          { key: "x", header: "", cell: (c) => (corp ? <FormDialog title="Editar categoría" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveCategoryAction} hidden={{ id: c.id }} fields={catFields} defaultValues={formValues(c, catFields)} /> : null) },
        ]} />
      </Section>
      <Section title="Configuraciones de IVA" description="Tasas y tratamientos disponibles al capturar. No todas las operaciones tienen la misma tasa; el sistema no suma IVA automáticamente." flush
        actions={corp ? <FormDialog title="Nueva configuración de IVA" triggerLabel="Nueva configuración" triggerSize="sm" action={saveTaxConfigAction} fields={taxFields} defaultValues={{ treatment: "TAXED", ratePct: "16", isActive: true }} /> : null}>
        <DataTable rows={taxes} empty={null} columns={[
          { key: "n", header: "Nombre", cell: (t) => t.name },
          { key: "t", header: "Tratamiento", cell: (t) => label("TaxTreatment", t.treatment) },
          { key: "r", header: "Tasa", align: "right", cell: (t) => `${dec(t.rate).times(100).toFixed(2)}%` },
          { key: "no", header: "Notas", cell: (t) => <span className="text-xs text-muted">{t.notes}</span> },
          { key: "s", header: "Estado", cell: (t) => (t.isActive ? <Badge tone="positive">Activa</Badge> : <Badge>Inactiva</Badge>) },
          { key: "x", header: "", cell: (t) => (corp ? <FormDialog title="Editar configuración" triggerLabel="Editar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" action={saveTaxConfigAction} hidden={{ id: t.id }} fields={taxFields} defaultValues={{ name: t.name, treatment: t.treatment, ratePct: dec(t.rate).times(100).toFixed(2), isActive: t.isActive, notes: t.notes ?? "" }} /> : null) },
        ]} />
      </Section>
    </div>
  );
}
