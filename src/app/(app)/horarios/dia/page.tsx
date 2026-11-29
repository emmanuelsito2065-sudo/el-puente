import Link from "next/link";
import { requirePage } from "@/server/context";
import { Card, buttonVariants } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { scheduleData } from "@/modules/schedules/queries";
import { branchNameMap } from "@/server/services/lookups";
import { addDays, localDateString, localTimeString, formatDate } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { label } from "@/lib/labels";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const metadata = { title: "Horario del día" };

export default async function DayPage({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const ctx = await requirePage("schedules:view");
  const sp = await searchParams;
  const dateStr = sp.fecha && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : new Date().toISOString().slice(0, 10);
  const day = new Date(`${dateStr}T00:00:00Z`);
  const { employees, assignments, daysOff, tz } = await scheduleData(ctx, addDays(day, -1), addDays(day, 2));
  const bmap = await branchNameMap(ctx.orgId);
  const emp = new Map(employees.map((e) => [e.id, e]));
  const rows = assignments.filter((a) => localDateString(a.startAt, tz) === dateStr);
  const off = daysOff.filter((o) => o.status === "APPROVED" && o.startDate.toISOString().slice(0, 10) <= dateStr && o.endDate.toISOString().slice(0, 10) >= dateStr);
  const unscheduled = employees.filter((e) => !rows.some((r) => r.employeeId === e.id) && !off.some((o) => o.employeeId === e.id));
  const nav = (d: Date) => `/horarios/dia?fecha=${d.toISOString().slice(0, 10)}`;
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(day, -1))} aria-label="Día anterior"><ChevronLeft /></Link>
          <span className="text-sm font-medium">{formatDate(day)}</span>
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(day, 1))} aria-label="Día siguiente"><ChevronRight /></Link>
        </div>
        <DataTable rows={rows} empty={<EmptyState title="Sin turnos programados este día" />} columns={[
          { key: "h", header: "Horario", cell: (a) => `${localTimeString(a.startAt, tz)} – ${localTimeString(a.endAt, tz)}` },
          { key: "e", header: "Empleado", cell: (a) => { const e = emp.get(a.employeeId); return e ? <Link className="hover:text-brand" href={`/rh/empleados/${e.id}`}>{fullName(e)}</Link> : "—"; } },
          { key: "p", header: "Puesto", cell: (a) => emp.get(a.employeeId)?.position?.title ?? "—" },
          { key: "s", header: "Turno", cell: (a) => a.shift?.name ?? "Personalizado" },
          { key: "b", header: "Sucursal", cell: (a) => bmap.get(a.branchId) },
          { key: "r", header: "Rol", cell: (a) => (a.isSupervisor ? "Responsable" : "") },
        ]} />
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-4"><p className="text-sm font-semibold">Descansos y ausencias aprobadas</p>
          {off.length === 0 ? <p className="mt-2 text-sm text-muted">Ninguna.</p> : <ul className="mt-2 space-y-1 text-sm">{off.map((o) => <li key={o.id}>{emp.get(o.employeeId) ? fullName(emp.get(o.employeeId)!) : ""} · {label("DayOffType", o.type)}</li>)}</ul>}
        </Card>
        <Card className="p-4"><p className="text-sm font-semibold">Personal sin turno asignado</p>
          {unscheduled.length === 0 ? <p className="mt-2 text-sm text-muted">Todo el personal tiene turno o ausencia.</p> : <ul className="mt-2 space-y-1 text-sm">{unscheduled.map((e) => <li key={e.id}>{fullName(e)}</li>)}</ul>}
        </Card>
      </div>
    </div>
  );
}
