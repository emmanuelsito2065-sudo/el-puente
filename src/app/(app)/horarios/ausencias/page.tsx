import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { requestDayOffAction, decideDayOffAction } from "@/app/actions/schedules";
import { employeeOptions, userNameMap } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { options, label } from "@/lib/labels";

export const metadata = { title: "Descansos y ausencias" };

export default async function DaysOffPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage(["schedules:view", "schedules:view_own"]);
  const p = listParams(await searchParams);
  const full = can(ctx, "schedules:view");
  const where = {
    employee: full ? { organizationId: ctx.orgId, ...branchScope(ctx, "schedules:view") } : { id: ctx.user.employeeId ?? "__none__" },
    ...(p.get("estado") ? { status: p.get("estado") as "REQUESTED" } : {}),
  };
  const [rows, total, empOpts, umap] = await Promise.all([
    db.dayOff.findMany({ where, orderBy: { startDate: "desc" }, skip: p.skip, take: p.pageSize, include: { employee: true } }),
    db.dayOff.count({ where }),
    full ? employeeOptions(ctx, "schedules:view") : Promise.resolve([]),
    userNameMap(ctx.orgId),
  ]);
  const selfOpt = !full && ctx.user.employeeId ? [{ value: ctx.user.employeeId, label: "Yo" }] : [];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">Vacaciones, incapacidades y permisos. Cuando se aprueban, ese día ya no se le puede poner turno y aparece en la cuadrícula. Los descansos de un solo día se ponen directo en la Semana. Nadie aprueba sus propias solicitudes.</p>
        {(full || ctx.user.employeeId) && (
          <FormDialog title="Registrar descanso o ausencia" triggerLabel="Nueva solicitud" action={requestDayOffAction}
            defaultValues={{ type: "REST", employeeId: selfOpt[0]?.value ?? "" }}
            fields={[
              { name: "employeeId", label: "Empleado", type: "select", options: full ? empOpts : selfOpt, required: true, full: true },
              { name: "type", label: "Tipo", type: "select", options: options("DayOffType"), required: true },
              { name: "startDate", label: "Desde", type: "date", required: true },
              { name: "endDate", label: "Hasta", type: "date", required: true },
              { name: "notes", label: "Notas", type: "textarea" },
            ]} />
        )}
      </div>
      <ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("ApprovalStatus") }]} />
      <DataTable rows={rows} empty={<EmptyState title="Sin solicitudes" />} columns={[
        { key: "e", header: "Empleado", cell: (d) => fullName(d.employee) },
        { key: "t", header: "Tipo", cell: (d) => label("DayOffType", d.type) },
        { key: "f", header: "Periodo", cell: (d) => `${formatDate(d.startDate)} – ${formatDate(d.endDate)}` },
        { key: "n", header: "Notas", cell: (d) => <span className="text-muted">{d.notes}</span> },
        { key: "s", header: "Estado", cell: (d) => <StatusBadge group="ApprovalStatus" value={d.status} /> },
        { key: "a", header: "Resolvió", cell: (d) => (d.approvedById ? umap.get(d.approvedById) : "—") },
        {
          key: "x", header: "", cell: (d) => d.status === "REQUESTED" && can(ctx, "schedules:approve", d.employee.branchId) && d.requestedById !== ctx.user.id && ctx.user.employeeId !== d.employeeId ? (
            <div className="flex gap-1">
              <ConfirmAction action={decideDayOffAction} payload={{ id: d.id, status: "APPROVED" }} label="Aprobar" variant="primary" title="Aprobar ausencia" message="Se bloquearán asignaciones de turno en esas fechas." />
              <ConfirmAction action={decideDayOffAction} payload={{ id: d.id, status: "REJECTED" }} label="Rechazar" variant="ghost" title="Rechazar ausencia" message="La solicitud quedará rechazada." reason />
            </div>
          ) : null,
        },
      ]} />
      <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
    </Card>
  );
}
