import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const projectFields = (o: { branches: Option[]; users: Option[]; objectives: Option[]; plans: Option[] }): FieldDef[] => [
  { name: "name", label: "Nombre", required: true, full: true }, { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Yo" },
  { name: "status", label: "Estado", type: "select", options: options("WorkStatus"), required: true }, { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true },
  { name: "budget", label: "Presupuesto", type: "money" }, { name: "startDate", label: "Inicio", type: "date" }, { name: "dueDate", label: "Fin", type: "date" },
  { name: "objectiveId", label: "Objetivo estratégico", type: "select", options: o.objectives, emptyLabel: "—" }, { name: "actionPlanId", label: "Plan de acción", type: "select", options: o.plans, emptyLabel: "—" },
  { name: "description", label: "Descripción", type: "textarea" },
];
