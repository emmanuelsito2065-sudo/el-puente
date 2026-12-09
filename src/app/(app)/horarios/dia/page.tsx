import Link from "next/link";
import { requirePage } from "@/server/context";
import { Card, buttonVariants } from "@/components/ui";
import { DataTable, EmptyState, Section } from "@/components/shared/page";
import { BranchChoice } from "@/components/schedules/branch-choice";
import { CoveragePanel } from "@/components/schedules/coverage-panel";
import { branchPlan, dayLabel, mondayOfDate, resolvePlanBranch, WEEKDAYS } from "@/modules/schedules/plan";
import { branchOptions } from "@/server/services/lookups";
import { addDays, formatDate } from "@/lib/dates";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const metadata = { title: "Horario del día" };

export default async function DayPage({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const ctx = await requirePage("schedules:view");
  const branchId = await resolvePlanBranch(ctx);
  if (!branchId) return <BranchChoice branches={await branchOptions(ctx, "schedules:view")} />;
  const sp = await searchParams;
  const dateStr = sp.fecha && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : new Date().toISOString().slice(0, 10);
  const day = new Date(`${dateStr}T00:00:00Z`);
  const plan = await branchPlan(ctx, branchId, day, 1);
  const rows = plan.employees.map((e) => ({ ...e, cell: plan.cells[`${e.id}:${dateStr}`] }));
  const working = rows.filter((r) => r.cell?.kind === "work").sort((a, b) => (a.cell!.label < b.cell!.label ? -1 : 1));
  const away = rows.filter((r) => r.cell && r.cell.kind !== "work");
  const free = rows.filter((r) => !r.cell);
  const nav = (d: Date) => `/horarios/dia?fecha=${d.toISOString().slice(0, 10)}`;
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(day, -1))} aria-label="Día anterior"><ChevronLeft /></Link>
          <span className="text-sm font-medium">{WEEKDAYS[(day.getUTCDay() + 6) % 7]} {formatDate(day)} · {plan.branch.name}</span>
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(day, 1))} aria-label="Día siguiente"><ChevronRight /></Link>
          <Link className={buttonVariants({ variant: "ghost", size: "sm" })} href="/horarios/dia">Hoy</Link>
          <Link className={buttonVariants({ variant: "secondary", size: "sm" })} href={`/horarios?semana=${mondayOfDate(dateStr).toISOString().slice(0, 10)}`}>Cambiar en la semana</Link>
        </div>
        <DataTable rows={working} empty={<EmptyState title="Nadie tiene turno este día" />} columns={[
          { key: "h", header: "Horario", cell: (r) => <span className="tabular-nums font-medium">{r.cell!.label}</span> },
          { key: "n", header: "Colaborador", cell: (r) => r.name },
          { key: "p", header: "Puesto", cell: (r) => r.position ?? "—" },
          { key: "t", header: "Turno", cell: (r) => (r.cell?.kind === "work" ? r.cell.detail : "") },
        ]} />
        {(away.length > 0 || free.length > 0) && (
          <div className="grid gap-4 border-t border-border p-4 text-sm md:grid-cols-2">
            <div><p className="mb-1 font-medium">Descansan o faltan</p>{away.length ? away.map((r) => <p key={r.id}>{r.name} — <span className="text-muted">{r.cell!.label}</span></p>) : <p className="text-muted">Nadie</p>}</div>
            <div><p className="mb-1 font-medium">Sin asignar</p>{free.length ? free.map((r) => <p key={r.id} className="text-warning">{r.name}</p>) : <p className="text-muted">Nadie</p>}</div>
          </div>
        )}
      </Card>
      <Section title="Cobertura del día" info="Cada media hora entre la apertura y el cierre: verde cubierto, amarillo falta alguien en un puesto, rojo sin nadie.">
        <CoveragePanel ruleNames={plan.rules.map((r) => r.name)} minStaff={Math.max(1, plan.branch.minStaff)} days={plan.days.map((d) => ({ ...d, label: dayLabel(d.date) }))} />
      </Section>
    </div>
  );
}
