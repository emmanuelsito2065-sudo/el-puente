import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge, StatCard, listParams } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { SubNav } from "@/components/shared/subnav";
import { Kanban } from "./kanban";
import { saveTaskAction, setTaskStatusAction } from "@/app/actions/work";
import { taskVisibility, canWorkOnTask } from "@/modules/work/service";
import { taskFormData } from "@/modules/work/queries";
import { branchNameMap, branchLabel, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { formatDateTime } from "@/lib/dates";
import { options } from "@/lib/labels";
import { taskFields } from "./fields";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Tareas y proyectos" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("tasks:view");
  const sp = await searchParams;
  const p = listParams(sp, { pageSize: 200 });
  const view = sp.vista ?? "lista";
  const base = taskVisibility(ctx, branchScope(ctx, "tasks:view", { corporateVisible: true }) as Prisma.TaskWhereInput);
  const where: Prisma.TaskWhereInput = {
    AND: [base, {
      organizationId: ctx.orgId, archivedAt: null,
      ...(p.get("estado") ? { status: p.get("estado") as "TODO" } : view === "kanban" ? { status: { not: "CANCELLED" } } : { status: { notIn: ["DONE", "CANCELLED"] } }),
      ...(p.get("prioridad") ? { priority: p.get("prioridad") as "HIGH" } : {}), ...(p.get("proyecto") ? { projectId: p.get("proyecto") } : {}),
      ...(p.get("responsable") === "yo" ? { assigneeUserId: ctx.user.id } : p.get("responsable") ? { assigneeUserId: p.get("responsable") } : {}),
      ...(p.q ? { title: { contains: p.q, mode: "insensitive" } } : {}),
    }],
  };
  const now = new Date();
  const [rows, fd, bmap, umap, tz, mine, overdue] = await Promise.all([
    db.task.findMany({ where, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { priority: "desc" }], take: p.pageSize, include: { project: true, collaborators: true, _count: { select: { subtasks: true } } } }),
    taskFormData(ctx), branchNameMap(ctx.orgId), userNameMap(ctx.orgId), getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId),
    db.task.count({ where: { organizationId: ctx.orgId, archivedAt: null, assigneeUserId: ctx.user.id, status: { notIn: ["DONE", "CANCELLED"] } } }),
    db.task.count({ where: { AND: [base, { organizationId: ctx.orgId, archivedAt: null, status: { notIn: ["DONE", "CANCELLED"] }, dueDate: { lt: now } }] } }),
  ]);
  const fields = taskFields(fd);
  const q = new URLSearchParams(Object.entries(sp).filter(([k]) => k !== "vista"));
  const groupBy = (key: (t: (typeof rows)[number]) => string) => [...new Set(rows.map(key))].map((g) => ({ g, items: rows.filter((t) => key(t) === g) }));
  const groups = view === "responsable" ? groupBy((t) => (t.assigneeUserId ? umap.get(t.assigneeUserId) ?? "—" : "Sin responsable"))
    : view === "sucursal" ? groupBy((t) => branchLabel(bmap, t.branchId))
    : view === "proyecto" ? groupBy((t) => t.project?.name ?? "Sin proyecto") : null;
  const table = (items: typeof rows) => (
    <DataTable rows={items} rowHref={(t) => `/tareas/${t.id}`} empty={<EmptyState title="No hay tareas" />} columns={[
      { key: "t", header: "Tarea", cell: (t) => <span>{t.title}{t._count.subtasks > 0 && <span className="ml-1 text-xs text-muted">({t._count.subtasks} subtareas)</span>}</span> },
      { key: "r", header: "Responsable", cell: (t) => (t.assigneeUserId ? umap.get(t.assigneeUserId) : "—") },
      { key: "p", header: "Prioridad", cell: (t) => <StatusBadge group="Priority" value={t.priority} /> },
      { key: "d", header: "Fecha límite", cell: (t) => <span className={t.dueDate && t.dueDate < now && !["DONE", "CANCELLED"].includes(t.status) ? "font-medium text-negative" : ""}>{formatDateTime(t.dueDate, tz)}</span> },
      { key: "pr", header: "Proyecto", cell: (t) => t.project?.name ?? "—" },
      { key: "b", header: "Ámbito", cell: (t) => branchLabel(bmap, t.branchId) },
      { key: "g", header: "Avance", align: "right", cell: (t) => `${t.progress}%` },
      { key: "s", header: "Estado", cell: (t) => <StatusBadge group="TaskStatus" value={t.status} /> },
    ]} />
  );
  return (
    <div className="space-y-6">
      <PageHeader title="Tareas y proyectos" description="Trabajo de la empresa: responsables, colaboradores, prioridades, fechas, subtareas, comentarios y archivos."
        actions={<>
          <Link href="/tareas/proyectos" className="text-sm text-brand hover:underline">Proyectos →</Link>
          {can(ctx, "tasks:create") && <FormDialog wide title="Nueva tarea" triggerLabel="Nueva tarea" action={saveTaskAction} fields={fields} defaultValues={{ priority: "MEDIUM", branchId: defaultBranchValue(ctx, "tasks:create"), assigneeUserId: ctx.user.id }} />}
        </>} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <StatCard label="Mis tareas abiertas" value={mine} href="/tareas?responsable=yo" />
        <StatCard label="Vencidas (visibles)" value={overdue} tone={overdue ? "negative" : "neutral"} />
        <StatCard label="En esta vista" value={rows.length} />
      </div>
      <SubNav items={[["lista", "Lista"], ["kanban", "Tablero"], ["responsable", "Por responsable"], ["sucursal", "Por sucursal"], ["proyecto", "Por proyecto"]].map(([v, l]) => ({ href: `/tareas?vista=${v}${q.toString() ? `&${q}` : ""}`, label: l! }))} exact={[]} />
      <Card>
        <ListFilters filters={[
          { name: "q", label: "Buscar tarea", type: "search" }, { name: "estado", label: "Estado", type: "select", options: options("TaskStatus") },
          { name: "prioridad", label: "Prioridad", type: "select", options: options("Priority") }, { name: "proyecto", label: "Proyecto", type: "select", options: fd.projects },
          { name: "responsable", label: "Responsable", type: "select", options: [{ value: "yo", label: "Yo" }, ...fd.users] },
        ]} />
        {view === "kanban" ? (
          <div className="p-3"><Kanban action={setTaskStatusAction} cards={rows.map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, assignee: t.assigneeUserId ? umap.get(t.assigneeUserId) ?? null : null, due: t.dueDate ? formatDateTime(t.dueDate, tz) : null, overdue: !!t.dueDate && t.dueDate < now && t.status !== "DONE", project: t.project?.name ?? null, canMove: canWorkOnTask(ctx, t) }))} /></div>
        ) : groups ? (
          <div className="divide-y divide-border">{groups.map(({ g, items }) => <div key={g}><p className="bg-canvas/60 px-4 py-2 text-sm font-semibold">{g} <span className="text-muted">({items.length})</span></p>{table(items)}</div>)}{groups.length === 0 && <EmptyState title="No hay tareas" />}</div>
        ) : table(rows)}
      </Card>
    </div>
  );
}
