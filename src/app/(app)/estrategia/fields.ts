import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";
import { STRATEGY_HELP as H } from "@/lib/strategy-guide";

export const analysisFields = (b: Option[]): FieldDef[] => [
  { name: "title", label: "Título", required: true, full: true, ...H.analysis.title },
  { name: "analysisDate", label: "Fecha", type: "date", required: true, ...H.analysis.analysisDate },
  { name: "branchId", label: "Ámbito", type: "select", options: b, required: true, ...H.analysis.branchId },
  { name: "description", label: "Contexto y propósito", type: "textarea", ...H.analysis.description },
];

export const objectiveFields = (o: { branches: Option[]; users: Option[]; departments: Option[]; parents: Option[] }): FieldDef[] => [
  { name: "title", label: "S · Objetivo específico", required: true, full: true, ...H.objective.title },
  { name: "indicator", label: "M · Indicador (cómo se mide)", required: true, ...H.objective.indicator },
  { name: "unit", label: "Unidad", ...H.objective.unit },
  { name: "baselineValue", label: "A · Valor inicial", required: true, ...H.objective.baselineValue },
  { name: "targetValue", label: "A · Meta", required: true, ...H.objective.targetValue },
  { name: "startDate", label: "Inicio", type: "date", ...H.objective.startDate },
  { name: "dueDate", label: "T · Fecha límite", type: "date", required: true, ...H.objective.dueDate },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "—", ...H.objective.ownerUserId },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true, ...H.analysis.branchId },
  { name: "departmentId", label: "Área", type: "select", options: o.departments, emptyLabel: "—" },
  { name: "parentId", label: "Contribuye al objetivo", type: "select", options: o.parents, emptyLabel: "Objetivo estratégico (nivel superior)", ...H.objective.parentId },
  { name: "status", label: "Estado", type: "select", options: options("ObjectiveStatus"), required: true, ...H.objective.status },
  { name: "description", label: "R · Por qué es relevante", type: "textarea", full: true, ...H.objective.description },
];

export const planFields = (o: { branches: Option[]; users: Option[]; objectives: Option[] }): FieldDef[] => [
  { name: "title", label: "Qué · Plan de acción", required: true, full: true, ...H.plan.title },
  { name: "objectiveId", label: "Objetivo", type: "select", options: o.objectives, emptyLabel: "—", ...H.plan.objectiveId },
  { name: "ownerUserId", label: "Quién · Responsable", type: "select", options: o.users, emptyLabel: "—", ...H.plan.ownerUserId },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true, ...H.analysis.branchId },
  { name: "status", label: "Estado", type: "select", options: options("WorkStatus"), required: true, ...H.plan.status },
  { name: "startDate", label: "Cuándo · Inicio", type: "date", ...H.plan.startDate },
  { name: "dueDate", label: "Cuándo · Fin", type: "date", ...H.plan.dueDate },
  { name: "budget", label: "Cuánto · Presupuesto", type: "money", ...H.plan.budget },
  { name: "description", label: "Para qué · Resultado esperado", type: "textarea", ...H.plan.description },
  { name: "initiatives", label: "Cómo · Acciones", type: "textarea", ...H.plan.initiatives },
  { name: "risks", label: "Riesgos del plan", type: "textarea", ...H.plan.risks },
  { name: "results", label: "Resultados obtenidos", type: "textarea", ...H.plan.results },
];

export const riskFields = (o: { branches: Option[]; users: Option[]; objectives: Option[] }): FieldDef[] => [
  { name: "title", label: "Riesgo", required: true, full: true, ...H.risk.title },
  { name: "probability", label: "Probabilidad (1-5)", type: "number", min: 1, max: 5, required: true, ...H.risk.probability },
  { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true, ...H.risk.impact },
  { name: "status", label: "Estado", type: "select", options: options("RiskStatus"), required: true, ...H.risk.status },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "—", ...H.risk.ownerUserId },
  { name: "objectiveId", label: "Objetivo relacionado", type: "select", options: o.objectives, emptyLabel: "—", ...H.risk.objectiveId },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true, ...H.analysis.branchId },
  { name: "description", label: "Causas y consecuencias", type: "textarea", ...H.risk.description },
  { name: "mitigation", label: "Medidas de mitigación", type: "textarea", ...H.risk.mitigation },
];

const SWOT_KEYS = ["STRENGTH", "WEAKNESS", "OPPORTUNITY", "THREAT"] as const;

export const swotItemFields = (users: Option[]): FieldDef[] => [
  { name: "quadrant", label: "Cuadrante", type: "select", required: true, options: SWOT_KEYS.map((k) => ({ value: k, label: `${H.swot[k].short} · ${H.swot[k].name} (${H.swot[k].side})` })), help: "Interno = depende de la empresa. Externo = viene del entorno." },
  { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true, help: H.swotItem.impact },
  { name: "description", label: "Descripción", type: "textarea", rows: 2, required: true, full: true, help: H.swotItem.description, placeholder: "Ej.: Tenemos el surtido de dulces a granel más amplio de la zona." },
  { name: "ownerUserId", label: "Responsable", type: "select", options: users, emptyLabel: "—" },
  { name: "evidence", label: "Evidencia", type: "textarea", rows: 2, help: H.swotItem.evidence, placeholder: "Ej.: 40% de las ventas de noviembre fueron de granel." },
  { name: "actions", label: "Acciones definidas", type: "textarea", rows: 2, help: H.swotItem.actions, placeholder: "Ej.: Ampliar el exhibidor de granel en temporada." },
];

export const pestelFactorFields = (users: Option[]): FieldDef[] => [
  { name: "category", label: "Categoría", type: "select", options: options("PestelCategory"), required: true, help: "P político · E económico · S social · T tecnológico · E ecológico · L legal." },
  { name: "impact", label: "Impacto (1-5)", type: "number", min: 1, max: 5, required: true, help: H.pestelFactor.impact },
  { name: "probability", label: "Probabilidad (1-5)", type: "number", min: 1, max: 5, required: true, help: H.pestelFactor.probability },
  { name: "ownerUserId", label: "Responsable", type: "select", options: users, emptyLabel: "—" },
  { name: "description", label: "Factor externo", type: "textarea", rows: 2, required: true, full: true, help: H.pestelFactor.description, placeholder: "Ej.: Aumento del precio del azúcar por parte de los proveedores." },
  { name: "response", label: "Medidas de respuesta", type: "textarea", rows: 2, full: true, help: H.pestelFactor.response, placeholder: "Ej.: Negociar precio fijo por 6 meses con dos proveedores." },
];
