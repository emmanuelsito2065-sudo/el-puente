import { requirePage } from "@/server/context";
import { can, hasOrgScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card, Badge } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { prepareClosingAction, closePeriodAction, reopenPeriodAction } from "@/app/actions/finance";
import { branchOptions, branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { formatMXN } from "@/lib/money";
import { formatDateTime, MONTHS_ES, SYSTEM_YEARS, clampSystemYear } from "@/lib/dates";

export const metadata = { title: "Cierres mensuales" };

export default async function ClosingsPage() {
  const ctx = await requirePage("finance:view");
  const scopes = await branchOptions(ctx, "finance:close", { includeCorporate: true });
  const [rows, bmap, umap] = await Promise.all([
    db.monthlyClosing.findMany({ where: { organizationId: ctx.orgId, ...(hasOrgScope(ctx) ? {} : { branchId: { in: scopes.map((s) => s.value) } }) }, orderBy: [{ year: "desc" }, { month: "desc" }] }),
    branchNameMap(ctx.orgId), userNameMap(ctx.orgId),
  ]);
  const now = new Date();
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="max-w-3xl text-sm text-muted">Preparar el cierre revisa inconsistencias. Al cerrar, el periodo queda bloqueado: no se registran ni aprueban movimientos con fecha en él; las correcciones se hacen con ajustes documentados en un periodo abierto. «Corporativo» cierra el periodo para toda la empresa.</p>
        {can(ctx, "finance:close") && <FormDialog title="Preparar cierre" triggerLabel="Preparar cierre" action={prepareClosingAction} defaultValues={{ year: String(clampSystemYear(now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear())), month: String(now.getUTCMonth() || 12), branchId: ctx.activeBranchId ?? "CORPORATE" }}
          fields={[{ name: "branchId", label: "Ámbito", type: "select", options: scopes, required: true }, { name: "year", label: "Año", type: "select", required: true, options: SYSTEM_YEARS.map((y) => ({ value: String(y), label: String(y) })) }, { name: "month", label: "Mes", type: "select", required: true, options: MONTHS_ES.map((m, i) => ({ value: String(i + 1), label: m })) }]} />}
      </div>
      <DataTable rows={rows} empty={<EmptyState title="Sin cierres registrados" />} columns={[
        { key: "p", header: "Periodo", cell: (c) => `${MONTHS_ES[c.month - 1]} ${c.year}` },
        { key: "b", header: "Ámbito", cell: (c) => branchLabel(bmap, c.branchId) },
        { key: "s", header: "Estado", cell: (c) => <StatusBadge group="ClosingStatus" value={c.status} /> },
        { key: "sum", header: "Resumen", cell: (c) => { const s = c.summary as { income?: string; expense?: string; approvedCount?: number } | null; return s ? <span className="text-xs">{s.approvedCount} mov. · Ingresos {formatMXN(s.income)} · Gastos {formatMXN(s.expense)}</span> : "—"; } },
        { key: "i", header: "Revisión", cell: (c) => { const issues = (c.issues as { level: string; message: string }[] | null) ?? []; return issues.length ? <ul className="text-xs">{issues.map((i) => <li key={i.message}><Badge tone={i.level === "error" ? "negative" : "warning"}>{i.level === "error" ? "Bloquea" : "Aviso"}</Badge> {i.message}</li>)}</ul> : <Badge tone="positive">Sin inconsistencias</Badge>; } },
        { key: "c", header: "Cerró", cell: (c) => (c.closedAt ? `${c.closedById ? umap.get(c.closedById) : ""} · ${formatDateTime(c.closedAt)}` : c.reopenReason ? `Reabierto: ${c.reopenReason}` : "—") },
        {
          key: "a", header: "", cell: (c) => (
            <div className="flex gap-1">
              {c.status !== "CLOSED" && can(ctx, "finance:close", c.branchId) && <FormDialog title="Actualizar revisión" triggerLabel="Revisar" triggerIcon="none" triggerVariant="ghost" triggerSize="sm" columns={1} action={prepareClosingAction} hidden={{ branchId: c.branchId ?? "CORPORATE", year: String(c.year), month: String(c.month) }} fields={[]} submitLabel="Volver a revisar" />}
              {c.status !== "CLOSED" && can(ctx, "finance:close", c.branchId) && <ConfirmAction action={closePeriodAction} payload={{ id: c.id }} label="Cerrar periodo" variant="primary" title="Cerrar periodo" message="Se verificará que no existan inconsistencias que bloqueen el cierre. El periodo quedará protegido contra modificaciones." reason reasonLabel="Notas del cierre" />}
              {c.status === "CLOSED" && can(ctx, "finance:close", null) && <ConfirmAction action={reopenPeriodAction} payload={{ id: c.id }} label="Reabrir" variant="ghost" title="Reabrir periodo" message="Reabrir un periodo cerrado es excepcional y queda auditado." reason reasonRequired />}
            </div>
          ),
        },
      ]} />
    </Card>
  );
}
