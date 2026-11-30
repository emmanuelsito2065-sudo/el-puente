import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const taskFields = (o: { branches: Option[]; users: Option[]; projects: Option[]; objectives: Option[]; procedures: Option[]; parents?: Option[] }): FieldDef[] => [
  { name: "title", label: "Tarea", required: true, full: true },
  { name: "assigneeUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Sin asignar" },
  { name: "priority", label: "Prioridad", type: "select", options: options("Priority"), required: true },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true },
  { name: "projectId", label: "Proyecto", type: "select", options: o.projects, emptyLabel: "—" },
  { name: "startDate", label: "Inicio", type: "date" }, { name: "dueDate", label: "Fecha límite", type: "datetime" },
  { name: "objectiveId", label: "Objetivo relacionado", type: "select", options: o.objectives, emptyLabel: "—" },
  { name: "procedureId", label: "Procedimiento relacionado", type: "select", options: o.procedures, emptyLabel: "—" },
  ...(o.parents ? [{ name: "parentTaskId", label: "Subtarea de", type: "select" as const, options: o.parents, emptyLabel: "—" }] : []),
  { name: "collaboratorIds", label: "Colaboradores", type: "multicheck", options: o.users },
  { name: "description", label: "Descripción", type: "textarea" },
];
