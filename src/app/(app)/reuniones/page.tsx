import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveMeetingAction } from "@/app/actions/work";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";
import { options } from "@/lib/labels";
import { meetingFields } from "./fields";

export const metadata = { title: "Reuniones" };

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("meetings:view");
  const p = listParams(await searchParams);
  const when = p.get("periodo") ?? "proximas";
  const now = new Date();
  const where = {
    organizationId: ctx.orgId, ...branchScope(ctx, "meetings:view", { corporateVisible: true }),
    ...(when === "proximas" ? { startsAt: { gte: new Date(now.getTime() - 3 * 3600000) } } : { startsAt: { lt: now } }),
    ...(p.get("estado") ? { status: p.get("estado") as "HELD" } : {}),
  };
  const [rows, total, bopts, bmap, uopts, umap, tz] = await Promise.all([
    db.meeting.findMany({ where, orderBy: { startsAt: when === "proximas" ? "asc" : "desc" }, skip: p.skip, take: p.pageSize, include: { _count: { select: { participants: true } }, minute: { select: { id: true } } } }),
    db.meeting.count({ where }), branchOptions(ctx, "meetings:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Reuniones y minutas" description="Programe reuniones corporativas o por sucursal, registre la minuta y convierta los acuerdos en tareas."
        actions={can(ctx, "meetings:create") ? <FormDialog wide title="Programar reunión" triggerLabel="Nueva reunión" action={saveMeetingAction} fields={meetingFields({ branches: bopts, users: uopts })} redirectTo="/reuniones/" redirectWithId defaultValues={{ branchId: defaultBranchValue(ctx, "meetings:create"), organizerUserId: ctx.user.id, participantIds: [ctx.user.id] }} /> : null} />
      <Card>
        <ListFilters filters={[{ name: "periodo", label: "Periodo", type: "select", options: [{ value: "proximas", label: "Próximas" }, { value: "pasadas", label: "Pasadas" }] }, { name: "estado", label: "Estado", type: "select", options: options("MeetingStatus") }]} />
        <DataTable rows={rows} rowHref={(m) => `/reuniones/${m.id}`} empty={<EmptyState title="Sin reuniones" />} columns={[
          { key: "t", header: "Reunión", cell: (m) => m.title }, { key: "d", header: "Fecha y hora", cell: (m) => formatDateTime(m.startsAt, tz) },
          { key: "o", header: "Responsable", cell: (m) => (m.organizerUserId ? umap.get(m.organizerUserId) : "—") }, { key: "p", header: "Participantes", align: "right", cell: (m) => m._count.participants },
          { key: "b", header: "Ámbito", cell: (m) => branchLabel(bmap, m.branchId) }, { key: "mi", header: "Minuta", cell: (m) => (m.minute ? "Registrada" : "—") },
          { key: "s", header: "Estado", cell: (m) => <StatusBadge group="MeetingStatus" value={m.status} /> },
        ]} />
        <Pagination page={p.page} pageSize={p.pageSize} total={total} query={p.query} />
      </Card>
    </div>
  );
}
