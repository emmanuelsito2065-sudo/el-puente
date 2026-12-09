import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Card, buttonVariants } from "@/components/ui";
import { FormDialog } from "@/components/shared/dialogs";
import { InfoTip } from "@/components/shared/info-tip";
import { BranchChoice } from "@/components/schedules/branch-choice";
import { planMonthAction } from "@/app/actions/schedules";
import { branchPlan, mondayOfDate, resolvePlanBranch, WEEKDAYS_SHORT } from "@/modules/schedules/plan";
import { branchOptions } from "@/server/services/lookups";
import { localDateString, MONTHS_ES } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { planMonthFields } from "./fields";

export const metadata = { title: "Horario del mes" };

const TONE = { ok: "border-l-positive", warn: "border-l-warning", bad: "border-l-negative" } as const;

export default async function MonthPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const ctx = await requirePage("schedules:view");
  const branchId = await resolvePlanBranch(ctx);
  if (!branchId) return <BranchChoice branches={await branchOptions(ctx, "schedules:view")} />;
  const sp = await searchParams;
  const now = new Date();
  const [y, m] = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? (sp.mes.split("-").map(Number) as [number, number]) : [now.getUTCFullYear(), now.getUTCMonth() + 1];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const next = new Date(Date.UTC(y, m, 1));
  const gridStart = mondayOfDate(first.toISOString().slice(0, 10));
  const weeks = Math.ceil(((next.getTime() - gridStart.getTime()) / 86400000) / 7);
  const plan = await branchPlan(ctx, branchId, gridStart, weeks * 7);
  const today = localDateString(new Date(), plan.tz);
  const month = `${y}-${String(m).padStart(2, "0")}`;
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const nxt = next.toISOString().slice(0, 7);
  const canEdit = can(ctx, "schedules:edit", branchId);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={`/horarios/mes?mes=${prev}`} aria-label="Mes anterior"><ChevronLeft /></Link>
        <span className="text-sm font-medium">{MONTHS_ES[m - 1]} {y} · {plan.branch.name}</span>
        <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={`/horarios/mes?mes=${nxt}`} aria-label="Mes siguiente"><ChevronRight /></Link>
        <InfoTip text="Cada día muestra cuánta gente trabaja y cuántos descansan. La raya de color: verde cubierto, amarillo falta gente, rojo hay huecos. Dé clic en un día para planearlo en la semana." />
        {canEdit && (
          <div className="ml-auto">
            <FormDialog title={`Planear ${MONTHS_ES[m - 1]} completo`} triggerLabel="Llenar el mes con una semana modelo" action={planMonthAction} fields={planMonthFields}
              description="Repite una semana ya planeada en todo el mes. Solo se llenan los días vacíos (desde hoy); lo que ya está planeado no se toca. Las vacaciones y ausencias se respetan."
              hidden={{ branchId, month }} defaultValues={{ baseWeek: mondayOfDate(today).toISOString().slice(0, 10), rotate: true }} />
          </div>
        )}
      </div>
      <div className="grid grid-cols-7 border-b border-border bg-canvas/60 text-xs font-semibold uppercase text-muted">
        {WEEKDAYS_SHORT.map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {plan.dates.map((d, i) => {
          const inMonth = d >= first.toISOString().slice(0, 10) && d < next.toISOString().slice(0, 10);
          const working = plan.employees.filter((e) => plan.cells[`${e.id}:${d}`]?.kind === "work").length;
          const resting = plan.employees.filter((e) => ["rest", "absence"].includes(plan.cells[`${e.id}:${d}`]?.kind ?? "")).length;
          const empty = plan.employees.length - working - resting;
          const day = plan.days[i]!;
          const level = day.alerts.some((a) => a.level === "bad") ? "bad" : day.alerts.length ? "warn" : "ok";
          return (
            <Link key={d} href={`/horarios?semana=${mondayOfDate(d).toISOString().slice(0, 10)}`}
              className={cn("min-h-[92px] border-b border-r border-border border-l-4 p-2 hover:bg-canvas", inMonth ? TONE[level] : "border-l-transparent bg-canvas/40 text-muted", d === today && "bg-brand/5")}>
              <p className={cn("text-xs font-medium", d === today && "text-brand")}>{Number(d.slice(8))}</p>
              {inMonth && plan.employees.length > 0 && (
                <div className="mt-1 space-y-0.5 text-[11px]">
                  <p>{working} {working === 1 ? "trabaja" : "trabajan"}</p>
                  {resting > 0 && <p className="text-muted">{resting} {resting === 1 ? "descansa" : "descansan"}</p>}
                  {empty > 0 && <p className="text-warning">{empty} sin asignar</p>}
                </div>
              )}
            </Link>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-4 px-4 py-2 text-xs text-muted">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-positive" />Cubierto</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-warning" />Falta gente en algún puesto</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-negative" />Huecos sin nadie</span>
        <span>Dé clic en un día para abrir esa semana.</span>
      </p>
    </Card>
  );
}
