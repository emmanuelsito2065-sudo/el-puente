import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export function planFields(employees: Option[]): FieldDef[] {
  return [
    { name: "employeeId", label: "Colaborador que se capacita", type: "select", options: employees, required: true, full: true, info: "La lista de lo que debe aprender se arma sola con las responsabilidades y procedimientos de su puesto. Después puede agregar o quitar temas." },
    { name: "trainerEmployeeId", label: "¿Quién lo capacita?", type: "select", options: employees, emptyLabel: "Por definir", sameScopeAs: "employeeId", info: "Debe ser de la misma sucursal. Quien capacita también puede palomear los temas aprendidos." },
    { name: "startDate", label: "Inicio", type: "date", required: true },
    { name: "duration", label: "Duración (periodo de prueba)", type: "select", required: true, options: [{ value: "1M", label: "1 mes (30 días)" }, { value: "2M", label: "2 meses" }, { value: "3M", label: "3 meses" }], info: "Normalmente la misma duración del periodo de prueba acordado en el paso 9." },
    { name: "goal", label: "Objetivo (opcional)", type: "textarea", rows: 2, full: true, placeholder: "P. ej. Que al terminar el mes pueda abrir y cerrar caja sola, sin errores." },
  ];
}

export function materialFields(positions: Option[], procedures: Option[]): FieldDef[] {
  return [
    { name: "positionId", label: "Puesto", type: "select", options: positions, required: true, info: "El material se muestra en el plan de todos los que ocupen este puesto." },
    { name: "audience", label: "¿Para quién es?", type: "select", options: options("MaterialAudience"), required: true, info: "«Para el colaborador»: lo que debe estudiar. «Para quien capacita»: guías y apoyos para usted o el encargado (el colaborador no lo ve en su PDF)." },
    { name: "title", label: "Título", required: true, full: true, placeholder: "P. ej. Cómo debe verse el área de dulces" },
    { name: "kind", label: "Tipo", type: "select", options: options("MaterialKind"), required: true, info: "Manual, video, imagen, documento, enlace o un procedimiento paso a paso. El archivo se adjunta después de guardar." },
    { name: "url", label: "Enlace (opcional)", placeholder: "https://…", showIf: { field: "kind", in: ["LINK", "VIDEO", "MANUAL", "DOCUMENT"] }, info: "Para videos largos use un enlace de YouTube o Google Drive." },
    { name: "procedureId", label: "Procedimiento (paso a paso)", type: "select", options: procedures, emptyLabel: "Elija…", showIf: { field: "kind", in: ["PROCEDURE"] }, info: "Los procedimientos se escriben en Procedimientos: objetivo, pasos con fotos, cómo se ve bien hecho y errores comunes." },
    { name: "description", label: "Descripción (opcional)", type: "textarea", rows: 2, full: true },
  ];
}
