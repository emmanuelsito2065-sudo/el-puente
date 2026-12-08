import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const procedureFields = (o: { branches: Option[]; users: Option[]; departments: Option[]; positions: Option[] }, edit = false): FieldDef[] => [
  { name: "code", label: "Clave", required: true, disabled: edit, placeholder: "P. ej. OP-001" }, { name: "title", label: "Nombre", required: true },
  { name: "kind", label: "Tipo", type: "select", options: options("ProcedureKind"), required: true }, { name: "frequency", label: "Frecuencia", type: "select", options: options("Frequency"), required: true },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true, disabled: edit, help: "Corporativo: lo heredan todas las sucursales." },
  { name: "departmentId", label: "Departamento", type: "select", options: o.departments, emptyLabel: "—" }, { name: "positionId", label: "Puesto", type: "select", options: o.positions, emptyLabel: "—" },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Yo" }, { name: "approverUserId", label: "Aprobador", type: "select", options: o.users, emptyLabel: "—" },
  { name: "objective", label: "Objetivo", type: "textarea", rows: 2, required: true }, { name: "scope", label: "Alcance", type: "textarea", rows: 2 },
  { name: "stepsText", label: "Paso a paso (uno por línea)", type: "textarea", rows: 10, required: true, full: true, info: "Escriba un paso por renglón, en orden. Si quiere, agregue quién lo hace y la evidencia separados por «|». Ejemplo: «Contar el efectivo de la caja | Cajera | Hoja de corte». Las fotos de cada paso se agregan después en la página del procedimiento." },
  { name: "expectedResult", label: "¿Cómo se ve bien hecho?", type: "textarea", rows: 3, full: true, placeholder: "P. ej. El mostrador queda limpio, sin cajas en el piso y con los precios visibles.", info: "Describa el resultado correcto para que cualquiera pueda revisarlo. Puede agregar fotos de ejemplo." },
  { name: "commonMistakes", label: "Errores comunes a evitar", type: "textarea", rows: 3, full: true, placeholder: "P. ej. Dejar billetes sin acomodar; olvidar firmar la hoja de corte.", info: "Lo que suele salir mal. Ayuda mucho a quien está aprendiendo." },
  { name: "resources", label: "Recursos necesarios", type: "textarea", rows: 2 }, { name: "evidence", label: "Evidencias requeridas", type: "textarea", rows: 2 },
  { name: "changeNote", label: edit ? "¿Qué cambió en esta versión?" : "Nota de la versión", full: true, required: edit },
];
