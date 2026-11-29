import Link from "next/link";
import { requirePage } from "@/server/context";
import { Card, buttonVariants } from "@/components/ui";
import { scheduleData } from "@/modules/schedules/queries";
import { addDays, localDateString, MONTHS_ES } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const metadata = { title: "Horario mensual" };

export default async function MonthPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const ctx = await requirePage("schedules:view");
  const sp = await searchParams;
  const [y, m] = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes.split("-").map(Number) as [number, number] : [new Date().getUTCFullYear(), new Date().getUTCMonth() + 1];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const next = new Date(Date.UTC(y, m, 1));
  const gridStart = addDays(first, -((first.getUTCDay() + 6) % 7));
  const { employees, assignments, daysOff, tz } = await scheduleData(ctx, addDays(gridStart, -1), addDays(gridStart, 43));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const nxt = next.toISOString().slice(0, 7);
  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={`/horarios/mes?mes=${prev}`} aria-label="Mes anterior"><ChevronLeft /></Link>
        <span className="text-sm font-medium">{MONTHS_ES[m - 1]} {y}</span>
        <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={`/horarios/mes?mes=${nxt}`} aria-label="Mes siguiente"><ChevronRight /></Link>
        <span className="ml-auto text-xs text-muted">{employees.length} empleados en el ámbito</span>
      </div>
      <div className="grid grid-cols-7 border-b border-border bg-canvas/60 text-xs font-semibold uppercase text-muted">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d) => {
          const k = key(d);
          const shifts = assignments.filter((a) => localDateString(a.startAt, tz) === k).length;
          const offs = daysOff.filter((o) => o.status === "APPROVED" && key(o.startDate) <= k && key(o.endDate) >= k).length;
          const inMonth = d >= first && d < next;
          return (
            <Link key={k} href={`/horarios/dia?fecha=${k}`} className={cn("min-h-[84px] border-b border-r border-border p-2 hover:bg-canvas", !inMonth && "bg-canvas/40 text-muted")}>
              <p className="text-xs font-medium">{d.getUTCDate()}</p>
              {shifts > 0 && <p className="mt-1 rounded bg-info-soft px-1 text-[11px] text-info">{shifts} turno(s)</p>}
              {offs > 0 && <p className="mt-1 rounded bg-gray-100 px-1 text-[11px] text-gray-700">{offs} ausencia(s)</p>}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}
