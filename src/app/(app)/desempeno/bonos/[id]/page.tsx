import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { Section, StatusBadge, DataTable, EmptyState, DetailList } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { saveBonusPlanAction, saveBonusRuleAction, calculateAwardAction, decideAwardAction } from "@/app/actions/performance";
import { branchOptions, branchNameMap, branchLabel, employeeOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { scaleName } from "@/lib/performance";
import { formatMXN } from "@/lib/money";
import { fullName } from "@/lib/utils";
import { formValues } from "@/lib/form-values";
import { planFields } from "../fields";

export default async function BonusPlanDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("bonuses:view");
  const { id } = await params;
  const p = await db.bonusPlan.findFirst({ where: { id, organizationId: ctx.orgId }, include: { rules: true, awards: { include: { employee: true, results: true, transaction: { select: { id: true, folio: true, status: true } } }, orderBy: { createdAt: "asc" } } } });
  if (!p || !canRead(ctx, "bonuses:view", p.branchId, true)) notFound();
  const [bopts, bmap, empOpts, umap, accounts] = await Promise.all([
    branchOptions(ctx, "bonuses:create", { includeCorporate: true }), branchNameMap(ctx.orgId), employeeOptions(ctx, "bonuses:create", p.branchId), userNameMap(ctx.orgId),
    db.financialAccount.findMany({ where: { organizationId: ctx.orgId, archivedAt: null }, orderBy: { name: "asc" } }),
  ]);
  const fields = planFields(bopts);
  const editable = can(ctx, "bonuses:edit", p.branchId) && p.status !== "CLOSED";
  const ruleFields = [
    { name: "name", label: "Regla", required: true }, { name: "metric", label: "Métrica (cómo se mide)", required: true },
    { name: "target", label: "Meta", required: true }, { name: "weight", label: "Ponderación", required: true }, { name: "description", label: "Descripción", type: "textarea" as const },
  ];
  const awardFields = [
    { name: "employeeId", label: "Empleado", type: "select" as const, options: empOpts, required: true, full: true },
    ...p.rules.map((r) => ({ name: `achieved.${r.id}`, label: `${r.name} — logrado (meta ${r.target.toString()})`, required: true })),
    { name: "finalAmount", label: "Monto final (opcional)", type: "money" as const, help: "Déjelo vacío para usar el monto calculado. Si lo modifica, justifique en notas." },
    { name: "notes", label: "Notas", type: "textarea" as const },
  ];
  // Desempeño junto al bono: la última evaluación del jefe ya enviada de cada persona.
  const evals = await db.evaluation.findMany({ where: { employeeId: { in: p.awards.map((a) => a.employeeId) }, kind: "MANAGER", status: { not: "DRAFT" } }, orderBy: { periodEnd: "desc" }, select: { id: true, employeeId: true, overallScore: true } });
  const lastEval = new Map<string, (typeof evals)[number]>();
  for (const ev of evals) if (!lastEval.has(ev.employeeId)) lastEval.set(ev.employeeId, ev);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/desempeno/bonos" className="text-sm text-muted hover:text-ink">← Bonos</Link>
          <h2 className="mt-1 text-lg font-semibold">{p.name}</h2>
          <p className="text-sm text-muted">{branchLabel(bmap, p.branchId)} · {formatDate(p.periodStart)} – {formatDate(p.periodEnd)} · Base {formatMXN(p.baseAmount)} · Mínimo {p.minAchievement.toString()}%</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge group="BonusPlanStatus" value={p.status} />
          {editable && <FormDialog wide title="Editar plan" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveBonusPlanAction} hidden={{ id: p.id }} fields={fields} defaultValues={formValues(p, fields, { branchId: p.branchId ?? "CORPORATE", minAchievement: p.minAchievement.toString() })} />}
        </div>
      </div>
      <Section title="Reglas y metas" description="Cumplimiento por regla = logrado ÷ meta (tope 120%). Cumplimiento total = promedio ponderado. Monto = base × cumplimiento, si alcanza el mínimo." flush
        actions={editable && p.awards.length === 0 ? <FormDialog title="Nueva regla" triggerLabel="Agregar regla" triggerSize="sm" action={saveBonusRuleAction} hidden={{ planId: p.id }} fields={ruleFields} defaultValues={{ weight: "1" }} /> : null}>
        <DataTable rows={p.rules} empty={<EmptyState title="Sin reglas" description="Defina al menos una regla con su meta y ponderación." />} columns={[
          { key: "n", header: "Regla", cell: (r) => r.name }, { key: "m", header: "Métrica", cell: (r) => r.metric },
          { key: "t", header: "Meta", align: "right", cell: (r) => r.target.toString() }, { key: "w", header: "Ponderación", align: "right", cell: (r) => r.weight.toString() },
        ]} />
      </Section>
      <Section title="Bonos por empleado" flush
        actions={p.status === "ACTIVE" && p.rules.length > 0 && can(ctx, "bonuses:create") ? <FormDialog wide title="Calcular bono" triggerLabel="Calcular bono" triggerSize="sm" action={calculateAwardAction} hidden={{ planId: p.id }} fields={awardFields} /> : null}>
        <DataTable rows={p.awards} empty={<EmptyState title="Sin bonos calculados" description={p.status !== "ACTIVE" ? "Active el plan para calcular bonos." : undefined} />} columns={[
          { key: "e", header: "Empleado", cell: (a) => fullName(a.employee) },
          {
            key: "ev", header: "Última evaluación", cell: (a) => {
              const ev = lastEval.get(a.employeeId);
              if (!can(ctx, "performance:view", a.employee.branchId)) return <span className="text-muted">—</span>;
              return ev?.overallScore ? <Link href={`/desempeno/evaluaciones/${ev.id}`} className="hover:underline">{ev.overallScore.toFixed(2)} / 5 <span className="text-xs text-muted">{scaleName(ev.overallScore.toString())}</span></Link> : <span className="text-xs text-muted">Sin evaluación</span>;
            },
          },
          { key: "c", header: "Cumplimiento", align: "right", cell: (a) => `${a.achievementPct.toFixed(1)}%` },
          { key: "k", header: "Calculado", align: "right", cell: (a) => formatMXN(a.calculatedAmount) },
          { key: "f", header: "Final", align: "right", cell: (a) => <strong>{formatMXN(a.finalAmount)}</strong> },
          { key: "s", header: "Estado", cell: (a) => <div><StatusBadge group="BonusAwardStatus" value={a.status} />{a.rejectionReason && <p className="text-xs text-negative">{a.rejectionReason}</p>}</div> },
          { key: "r", header: "Registró / aprobó", cell: (a) => <span className="text-xs">{a.createdById ? umap.get(a.createdById) : ""}{a.approvedById ? ` / ${umap.get(a.approvedById)}` : ""}</span> },
          {
            key: "x", header: "", cell: (a) => (
              <div className="flex flex-wrap gap-1">
                {["DRAFT", "REJECTED"].includes(a.status) && can(ctx, "bonuses:create", a.employee.branchId) && <ConfirmAction action={decideAwardAction} payload={{ id: a.id, decision: "SUBMIT" }} label="Enviar" title="Enviar a aprobación" message="El bono quedará pendiente de aprobación por otro usuario." />}
                {a.status === "PENDING_APPROVAL" && can(ctx, "bonuses:approve", a.employee.branchId) && a.createdById !== ctx.user.id && ctx.user.employeeId !== a.employeeId && <ConfirmAction action={decideAwardAction} payload={{ id: a.id, decision: "APPROVE" }} label="Aprobar" variant="primary" title="Aprobar bono" message={`Aprobará ${formatMXN(a.finalAmount)} para ${fullName(a.employee)}.`} />}
                {a.status === "PENDING_APPROVAL" && can(ctx, "bonuses:reject", a.employee.branchId) && a.createdById !== ctx.user.id && ctx.user.employeeId !== a.employeeId && <ConfirmAction action={decideAwardAction} payload={{ id: a.id, decision: "REJECT" }} label="Rechazar" variant="ghost" title="Rechazar bono" message="El bono regresará para corrección." reason reasonRequired />}
                {a.status === "APPROVED" && can(ctx, "bonuses:pay", a.employee.branchId) && ctx.user.employeeId !== a.employeeId && (
                  <FormDialog title="Registrar pago del bono" description="Se registrará un gasto en Finanzas (categoría «Bonos al personal»), sujeto a sus reglas de aprobación." triggerLabel="Pagar" triggerIcon="none" triggerSize="sm" action={decideAwardAction} hidden={{ id: a.id, decision: "PAY" }} columns={1}
                    fields={[{ name: "accountId", label: "Cuenta de pago", type: "select", required: true, options: accounts.filter((x) => !x.branchId || x.branchId === a.employee.branchId).map((x) => ({ value: x.id, label: x.name })) }]} />
                )}
                {a.transaction && <Link className="text-xs text-brand hover:underline" href={`/finanzas/movimientos/${a.transaction.id}`}>Folio #{a.transaction.folio}</Link>}
              </div>
            ),
          },
        ]} />
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Descripción"><DetailList columns={1} items={[{ label: "Descripción y criterios", value: <span className="prose-content">{p.description}</span> }]} /></Section>
        <Section title="Historial"><HistoryPanel entityType={["BonusPlan", "BonusAward"]} entityId={p.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
