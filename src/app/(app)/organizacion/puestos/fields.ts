import type { FieldDef, Option } from "@/components/shared/entity-form";

export function positionFields(bopts: Option[], dopts: Option[], popts: Option[]): FieldDef[] {
  return [
    { name: "title", label: "Nombre del puesto", required: true },
    { name: "departmentId", label: "Departamento", type: "select", options: dopts, emptyLabel: "Sin departamento" },
    { name: "reportsToId", label: "Superior inmediato", type: "select", options: popts, emptyLabel: "Ninguno (nivel superior)" },
    { name: "branchId", label: "Ámbito de aplicación", type: "select", options: bopts, required: true },
    { name: "headcount", label: "Plazas autorizadas", type: "number", min: 0, required: true },
    { name: "objective", label: "Objetivo del puesto", type: "textarea", rows: 2 },
    { name: "functions", label: "Funciones", type: "textarea" },
    { name: "requirements", label: "Requisitos", type: "textarea" },
    { name: "indicators", label: "Indicadores de desempeño", type: "textarea", rows: 2 },
    { name: "authority", label: "Autoridad y decisiones que puede tomar", type: "textarea", rows: 2 },
  ];
}
