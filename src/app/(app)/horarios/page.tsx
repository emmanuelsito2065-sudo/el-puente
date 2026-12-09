import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Card, buttonVariants } from "@/components/ui";
import { EmptyState, Section } from "@/components/shared/page";
import { ConfirmAction } from "@/components/shared/dialogs";
import { PdfButton } from "@/components/shared/pdf-button";
import { InfoTip } from "@/components/shared/info-tip";
import { WeekGrid } from "@/components/schedules/week-grid";
import { CoveragePanel } from "@/components/schedules/coverage-panel";
import { BranchChoice } from "@/components/schedules/branch-choice";
import { copyWeekAction } from "@/app/actions/schedules";
import { branchPlan, dayLabel, mondayOfDate, resolvePlanBranch, loadBranchPlan } from "@/modules/schedules/plan";
import { branchOptions } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { db } from "@/server/db";
import { addDays, formatDate, localDateString } from "@/lib/dates";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const metadata = { title: "Horario de la semana" };

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const ctx = await requirePage(["schedules:view", "schedules:view_own"]);
  const sp = await searchParams;
  const monday = mondayOfDate(sp.semana);
  const week = monday.toISOString().slice(0, 10);
  const nav = (d: Date) => `/horarios?semana=${d.toISOString().slice(0, 10)}`;
  const weekNav = (
    <div className="flex items-center gap-2">
      <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(monday, -7))} aria-label="Semana anterior"><ChevronLeft /></Link>
      <span className="text-sm font-medium">Semana del {formatDate(monday)} al {formatDate(addDays(monday, 6))}</span>
      <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(monday, 7))} aria-label="Semana siguiente"><ChevronRight /></Link>
      <Link className={buttonVariants({ variant: "ghost", size: "sm" })} href="/horarios">Esta semana</Link>
    </div>
  );

  // Colaborador sin permiso de ver a todos: solo su propio horario.
  if (!can(ctx, "schedules:view")) {
    const me = ctx.user.employeeId ? await db.employee.findFirst({ where: { id: ctx.user.employeeId, organizationId: ctx.orgId } }) : null;
    if (!me) return <Card><EmptyState title="Su usuario no está vinculado a un expediente de colaborador" description="Pida a Recursos humanos que lo vincule para ver su horario." /></Card>;
    const plan = await loadBranchPlan(ctx, me.branchId, monday, 7);
    const tz = plan.tz;
    const today = localDateString(new Date(), tz);
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          {weekNav}
          <PdfButton doc="horario-individual" id={me.id} params={{ semana: week }} label="Mi horario en PDF" signatures={false} />
        </div>
        <WeekGrid canEdit={false} maxWeeklyHours={999}
          dates={plan.dates.map((d) => ({ date: d, label: dayLabel(d), today: d === today }))}
          employees={plan.employees.filter((e) => e.id === me.id)} hours={{ [me.id]: plan.hours[me.id] ?? 0 }} shifts={[]}
          cells={Object.fromEntries(Object.entries(plan.cells).filter(([k]) => k.startsWith(`${me.id}:`)))} />
      </Card>
    );
  }

  const branchId = await resolvePlanBranch(ctx);
  if (!branchId) return <BranchChoice branches={await branchOptions(ctx, "schedules:view")} />;

  const [plan, maxWeeklyHours] = await Promise.all([branchPlan(ctx, branchId, monday, 7), getSetting(ctx.orgId, "schedules.maxWeeklyHours", branchId)]);
  const today = localDateString(new Date(), plan.tz);
  const canEdit = can(ctx, "schedules:edit", branchId);
  const badDays = plan.days.filter((d) => d.alerts.some((a) => a.level === "bad")).length;
  const warnDays = plan.days.filter((d) => d.alerts.length && !d.alerts.some((a) => a.level === "bad")).length;
  const empOpts = plan.employees.map((e) => ({ value: e.id, label: `${e.name}${e.position ? ` — ${e.position}` : ""}` }));

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          {weekNav}
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <ConfirmAction action={copyWeekAction} payload={{ branchId, from: addDays(monday, -7).toISOString().slice(0, 10), to: week }}
                label="Copiar semana anterior" title="Copiar la semana anterior"
                message="Se copian los turnos y descansos de la semana pasada a esta semana. Solo se llenan los días vacíos: lo que ya está planeado no se toca." />
            )}
            <PdfButton doc="horario-general" params={{ semana: week, sucursal: branchId }} label="Horario general (PDF)" description="Hoja horizontal con toda la gente de la sucursal y la cobertura de mañana y tarde." />
            {empOpts.length > 0 && (
              <PdfButton doc="horario-individual" label="Horario de una persona (PDF)" receipt receiptLabel="Incluir «Recibí mi horario» para que firme"
                choose={{ name: "id", label: "Colaborador", options: empOpts }} params={{ semana: week }} description="Para entregarle su horario impreso a cada colaborador." />
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-canvas/50 px-4 py-2 text-xs text-muted">
          <span className="font-medium text-ink">{plan.branch.name}</span>
          <span>Abre {plan.branch.openTime ?? "06:30"} · Cierra {plan.branch.closeTime ?? "19:00"} · Mínimo en tienda: {plan.branch.minStaff}</span>
          {badDays > 0 && <span className="font-medium text-negative">{badDays} día(s) con huecos sin cubrir</span>}
          {warnDays > 0 && <span className="font-medium text-warning">{warnDays} día(s) donde falta gente</span>}
          {badDays + warnDays === 0 && plan.employees.length > 0 && <span className="font-medium text-positive">Toda la semana cubierta</span>}
          <InfoTip text="Dé clic en el día de una persona para ponerle un turno, un descanso o dejarlo vacío. Los turnos salen de «Plantillas». Cada cambio queda en el historial." />
        </div>
        {plan.employees.length === 0 ? (
          <EmptyState title="No hay colaboradores activos en esta sucursal" description="Registre al personal en Recursos humanos para planear su horario." />
        ) : (
          <WeekGrid canEdit={canEdit} maxWeeklyHours={maxWeeklyHours}
            dates={plan.dates.map((d) => ({ date: d, label: dayLabel(d), today: d === today }))}
            employees={plan.employees} cells={plan.cells} hours={plan.hours} shifts={plan.shifts} />
        )}
        {canEdit && plan.shifts.length === 0 && (
          <p className="border-t border-border px-4 py-3 text-sm">Primero cree las plantillas de turno (mañana, tarde, partido, apoyo). <Link className="font-medium text-brand underline" href="/horarios/plantillas">Ir a Plantillas</Link></p>
        )}
      </Card>

      {plan.employees.length > 0 && (
        <Section title="Cobertura de la semana" info="Revisa que nunca falte gente: en la tienda (mínimo total) y en cada grupo de puestos (p. ej. 2 cajeras en la mañana y 2 en la tarde). Las reglas se cambian en Más opciones → Configuración.">
          <CoveragePanel ruleNames={plan.rules.map((r) => r.name)} minStaff={Math.max(1, plan.branch.minStaff)}
            days={plan.days.map((d) => ({ ...d, label: dayLabel(d.date) }))} />
        </Section>
      )}
    </div>
  );
}
