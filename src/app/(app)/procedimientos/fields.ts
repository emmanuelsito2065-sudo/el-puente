import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const procedureFields = (o: { branches: Option[]; users: Option[]; departments: Option[]; positions: Option[] }, edit = false): FieldDef[] => [
  { name: "code", label: "Clave", required: true, disabled: edit, placeholder: "P. ej. OP-001" }, { name: "title", label: "Nombre", required: true },
  { name: "kind", label: "Tipo", type: "select", options: options("ProcedureKind"), required: true }, { name: "frequency", label: "Frecuencia", type: "select", options: options("Frequency"), required: true },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true, disabled: edit, help: "Corporativo: lo heredan todas las sucursales." },
  { name: "departmentId", label: "Departamento", type: "select", options: o.departments, emptyLabel: "—" }, { name: "positionId", label: "Puesto", type: "select", options: o.positions, emptyLabel: "—" },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Yo" }, { name: "approverUserId", label: "Aprobador", type: "select", options: o.users, emptyLabel: "—" },
  { name: "objective", label: "Objetivo", type: "textarea", rows: 2, required: true }, { name: "scope", label: "Alcance", type: "textarea", rows: 2 },
  { name: "stepsText", label: "Pasos (uno por línea: instrucción | responsable | evidencia)", type: "textarea", rows: 10, required: true },
  { name: "resources", label: "Recursos necesarios", type: "textarea", rows: 2 }, { name: "evidence", label: "Evidencias requeridas", type: "textarea", rows: 2 },
  { name: "changeNote", label: edit ? "¿Qué cambió en esta versión?" : "Nota de la versión", full: true, required: edit },
];
