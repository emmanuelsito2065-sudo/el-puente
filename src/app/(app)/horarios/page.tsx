import Link from "next/link";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card, buttonVariants } from "@/components/ui";
import { EmptyState } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { saveAssignmentAction, bulkAssignAction, cancelAssignmentAction } from "@/app/actions/schedules";
import { scheduleData, mondayOf } from "@/modules/schedules/queries";
import { branchNameMap, employeeOptions } from "@/server/services/lookups";
import { addDays, localDateString, localTimeString, formatDate } from "@/lib/dates";
import { fullName, cn } from "@/lib/utils";
import { label } from "@/lib/labels";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const metadata = { title: "Horarios" };
const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const ctx = await requirePage(["schedules:view", "schedules:view_own"]);
  const sp = await searchParams;
  const monday = mondayOf(sp.semana);
  const sunday = addDays(monday, 7);
  const { employees, assignments, daysOff, tz, full } = await scheduleData(ctx, addDays(monday, -1), addDays(sunday, 1));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i).toISOString().slice(0, 10));
  const canCreate = can(ctx, "schedules:create");
  const [bmap, empOpts, shifts] = await Promise.all([
    branchNameMap(ctx.orgId),
    canCreate ? employeeOptions(ctx, "schedules:create") : Promise.resolve([]),
    db.shift.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...(ctx.activeBranchId ? { OR: [{ branchId: ctx.activeBranchId }, { branchId: null }] } : {}) }, orderBy: { startTime: "asc" } }),
  ]);
  const shiftOpts = shifts.map((s) => ({ value: s.id, label: `${s.name} (${s.startTime}–${s.endTime})${s.branchId ? ` · ${bmap.get(s.branchId)}` : ""}` }));
  const nav = (d: Date) => `/horarios?semana=${d.toISOString().slice(0, 10)}`;
  const hoursOf = (empId: string) => assignments.filter((a) => a.employeeId === empId && days.includes(localDateString(a.startAt, tz))).reduce((t, a) => t + (a.endAt.getTime() - a.startAt.getTime()) / 3.6e6 - (a.shift?.breakMinutes ?? 0) / 60, 0);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(monday, -7))} aria-label="Semana anterior"><ChevronLeft /></Link>
          <span className="text-sm font-medium">Semana del {formatDate(monday)} al {formatDate(addDays(monday, 6))}</span>
          <Link className={buttonVariants({ variant: "secondary", size: "icon" })} href={nav(addDays(monday, 7))} aria-label="Semana siguiente"><ChevronRight /></Link>
          <Link className={buttonVariants({ variant: "ghost", size: "sm" })} href="/horarios">Hoy</Link>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <FormDialog title="Asignar turno" triggerLabel="Asignar turno" action={saveAssignmentAction}
              defaultValues={{ date: days[0] }}
              fields={[
                { name: "employeeId", label: "Empleado", type: "select", options: empOpts, required: true, full: true },
                { name: "date", label: "Fecha", type: "date", required: true },
                { name: "shiftId", label: "Turno", type: "select", options: shiftOpts, emptyLabel: "Horario personalizado" },
                { name: "startTime", label: "Inicio (si es personalizado)", type: "time", showIf: { field: "shiftId", in: [""] } },
                { name: "endTime", label: "Fin (si es personalizado)", type: "time", showIf: { field: "shiftId", in: [""] } },
                { name: "breakMinutes", label: "Descanso (min)", type: "number", showIf: { field: "shiftId", in: [""] } },
                { name: "isSupervisor", label: "Responsable", type: "checkbox", placeholder: "Responsable del turno" },
                { name: "notes", label: "Notas", full: true },
              ]} />
            <FormDialog wide title="Asignación masiva" description="Asigna un turno a varios empleados en un rango de fechas y días de la semana. Los conflictos se omiten y se informan." triggerLabel="Asignación masiva" triggerVariant="secondary" action={bulkAssignAction}
              defaultValues={{ from: days[0], to: days[6], weekdays: ["1", "2", "3", "4", "5", "6"] }}
              fields={[
                { name: "shiftId", label: "Turno", type: "select", options: shiftOpts, required: true },
                { name: "from", label: "Desde", type: "date", required: true },
                { name: "to", label: "Hasta", type: "date", required: true },
                { name: "weekdays", label: "Días", type: "multicheck", options: [["1", "Lunes"], ["2", "Martes"], ["3", "Miércoles"], ["4", "Jueves"], ["5", "Viernes"], ["6", "Sábado"], ["0", "Domingo"]].map(([v, l]) => ({ value: v!, label: l! })) },
                { name: "employeeIds", label: "Empleados", type: "multicheck", options: empOpts },
              ]} />
          </div>
        )}
      </div>
      {!full && !ctx.user.employeeId ? <EmptyState title="Su usuario no está vinculado a un expediente de empleado" /> : employees.length === 0 ? (
        <EmptyState title="No hay personal activo en el ámbito seleccionado" description="Registre empleados en Recursos humanos o seleccione otra sucursal." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="bg-canvas/60">
                <th className="sticky left-0 z-10 w-56 border-b border-r border-border bg-canvas px-3 py-2 text-left text-xs font-semibold uppercase text-muted">Empleado</th>
                {days.map((d, i) => <th key={d} className={cn("border-b border-border px-2 py-2 text-left text-xs font-semibold uppercase text-muted", d === localDateString(new Date(), tz) && "text-brand")}>{DAYS[i]} {d.slice(8)}</th>)}
                <th className="border-b border-border px-2 py-2 text-right text-xs font-semibold uppercase text-muted">Horas</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="sticky left-0 z-10 border-b border-r border-border bg-white px-3 py-2">
                    <Link href={`/rh/empleados/${e.id}`} className="font-medium hover:text-brand">{fullName(e)}</Link>
                    <p className="text-xs text-muted">{e.position?.title ?? ""}{!ctx.activeBranchId ? ` · ${bmap.get(e.branchId)}` : ""}</p>
                  </td>
                  {days.map((d) => {
                    const items = assignments.filter((a) => a.employeeId === e.id && localDateString(a.startAt, tz) === d);
                    const off = daysOff.find((o) => o.employeeId === e.id && o.startDate.toISOString().slice(0, 10) <= d && o.endDate.toISOString().slice(0, 10) >= d);
                    return (
                      <td key={d} className="border-b border-border px-1.5 py-1.5">
                        {off && <div className={cn("mb-1 rounded px-1.5 py-1 text-xs", off.status === "APPROVED" ? "bg-gray-100 text-gray-700" : "border border-dashed border-warning text-warning")}>{label("DayOffType", off.type)}{off.status === "REQUESTED" ? " (solicitado)" : ""}</div>}
                        {items.map((a) => (
                          <div key={a.id} className="group mb-1 rounded px-1.5 py-1 text-xs text-white" style={{ backgroundColor: a.shift?.color ?? "#2563EB" }} title={a.notes ?? undefined}>
                            <div className="flex items-center justify-between gap-1">
                              <span>{localTimeString(a.startAt, tz)}–{localTimeString(a.endAt, tz)}{a.isSupervisor ? " ★" : ""}</span>
                              {can(ctx, "schedules:edit", a.branchId) && <span className="opacity-80 group-hover:opacity-100"><ConfirmAction action={cancelAssignmentAction} payload={{ id: a.id }} label="×" variant="ghost" size="sm" title="Cancelar turno" message="El turno quedará cancelado (se conserva en el historial)." reason /></span>}
                            </div>
                            {a.shift && <span className="opacity-90">{a.shift.name}</span>}
                          </div>
                        ))}
                      </td>
                    );
                  })}
                  <td className="border-b border-border px-2 py-2 text-right tabular-nums">{hoursOf(e.id).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-border px-4 py-2 text-xs text-muted">★ Responsable del turno. Las advertencias de descanso mínimo y horas semanales se muestran al asignar; los traslapes y ausencias aprobadas bloquean la asignación.</p>
    </Card>
  );
}
