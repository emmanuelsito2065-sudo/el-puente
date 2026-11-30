import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const analysisFields = (b: Option[]): FieldDef[] => [
  { name: "title", label: "Título", required: true, full: true }, { name: "analysisDate", label: "Fecha", type: "date", required: true },
  { name: "branchId", label: "Ámbito", type: "select", options: b, required: true }, { name: "description", label: "Contexto", type: "textarea" },
];

export const objectiveFields = (o: { branches: Option[]; users: Option[]; departments: Option[]; parents: Option[] }): FieldDef[] => [
  { name: "title", label: "Objetivo (específico)", required: true, full: true },
  { name: "indicator", label: "Indicador (medible)", required: true }, { name: "unit", label: "Unidad", placeholder: "%, $, clientes…" },
  { name: "baselineValue", label: "Valor inicial", required: true }, { name: "targetValue", label: "Meta (alcanzable)", required: true },
  { name: "startDate", label: "Inicio", type: "date" }, { name: "dueDate", label: "Fecha límite (temporal)", type: "date", required: true },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "—" }, { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true },
  { name: "departmentId", label: "Área", type: "select", options: o.departments, emptyLabel: "—" }, { name: "parentId", label: "Contribuye al objetivo", type: "select", options: o.parents, emptyLabel: "Objetivo estratégico (nivel superior)" },
  { name: "status", label: "Estado", type: "select", options: options("ObjectiveStatus"), required: true }, { name: "description", label: "Descripción y relevancia", type: "textarea" },
];

export const planFields = (o: { branches: Option[]; users: Option[]; objectives: Option[] }): FieldDef[] => [
  { name: "title", label: "Plan de acción", required: true, full: true }, { name: "objectiveId", label: "Objetivo", type: "select", options: o.objectives, emptyLabel: "—" },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "—" }, { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true },
  { name: "status", label: "Estado", type: "select", options: options("WorkStatus"), required: true }, { name: "startDate", label: "Inicio", type: "date" }, { name: "dueDate", label: "Fin", type: "date" },
  { name: "budget", label: "Presupuesto", type: "money" }, { name: "description", label: "Descripción", type: "textarea" }, { name: "initiatives", label: "Iniciativas", type: "textarea" },
  { name: "risks", label: "Riesgos", type: "textarea" }, { name: "results", label: "Resultados", type: "textarea" },
];

export const riskFields = (o: { branches: Option[]; users: Option[]; objectives: Option[] }): FieldDef[] => [
  { name: "title", label: "Riesgo", required: true, full: true }, { name: "probability", label: "Probabilidad (1-5)", type: "number", min: 1, max: 5, required: true },
  { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true }, { name: "status", label: "Estado", type: "select", options: options("RiskStatus"), required: true },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "—" }, { name: "objectiveId", label: "Objetivo relacionado", type: "select", options: o.objectives, emptyLabel: "—" },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true }, { name: "description", label: "Descripción", type: "textarea" }, { name: "mitigation", label: "Medidas de mitigación", type: "textarea" },
];
