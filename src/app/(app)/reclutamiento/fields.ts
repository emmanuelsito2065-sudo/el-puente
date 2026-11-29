import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export function vacancyFields(o: { branches: Option[]; departments: Option[]; positions: Option[]; users: Option[]; questionnaires: Option[] }): FieldDef[] {
  return [
    { name: "title", label: "Nombre del puesto", required: true },
    { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true },
    { name: "departmentId", label: "Departamento", type: "select", options: o.departments, emptyLabel: "—" },
    { name: "positionId", label: "Puesto del organigrama", type: "select", options: o.positions, emptyLabel: "—" },
    { name: "employmentType", label: "Tipo de contratación", type: "select", options: options("EmploymentType"), required: true },
    { name: "openings", label: "Plazas", type: "number", min: 1, required: true },
    { name: "schedule", label: "Horario", placeholder: "P. ej. Lunes a sábado 7:00–15:00" },
    { name: "closesAt", label: "Fecha de cierre", type: "date" },
    { name: "salaryMin", label: "Sueldo mínimo", type: "money" },
    { name: "salaryMax", label: "Sueldo máximo", type: "money" },
    { name: "showSalary", label: "Mostrar", type: "checkbox", placeholder: "Mostrar rango de sueldo en la publicación" },
    { name: "ownerUserId", label: "Responsable del proceso", type: "select", options: o.users, emptyLabel: "Yo" },
    { name: "questionnaireId", label: "Cuestionario de evaluación", type: "select", options: o.questionnaires, emptyLabel: "Cuestionario predeterminado" },
    { name: "description", label: "Descripción de la vacante", type: "textarea", required: true },
    { name: "responsibilities", label: "Responsabilidades", type: "textarea" },
    { name: "requirements", label: "Requisitos", type: "textarea", help: "Solo requisitos relacionados con el puesto. Evite criterios discriminatorios (edad, sexo, estado civil, apariencia, etc.)." },
    { name: "candidateProfile", label: "Perfil del candidato (interno)", type: "textarea" },
  ];
}
