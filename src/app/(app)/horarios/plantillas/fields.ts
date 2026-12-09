import type { FieldDef } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

type Opt = { value: string; label: string };

export function shiftFields(branchOpts: Opt[]): FieldDef[] {
  return [
    { name: "name", label: "Nombre del turno", required: true, placeholder: "P. ej. Mañana, Tarde, Partido", info: "Un nombre corto que todos entiendan. Aparece en la cuadrícula y en el horario impreso." },
    { name: "branchId", label: "Sucursal", type: "select", options: branchOpts, required: true, info: "Cada sucursal tiene sus propios horarios. «Corporativo» sirve para todas." },
    { name: "kind", label: "Tipo de turno", type: "select", options: options("ShiftKind"), required: true, full: true, info: "Corrido: entra y sale una vez. Partido: trabaja dos ratos con un descanso largo en medio (p. ej. 6:30–10:30 y 15:00–19:00). Apoyo: turno para cubrir a quien descansa o falta." },
    { name: "startTime", label: "Entrada", type: "time", required: true },
    { name: "endTime", label: "Salida", type: "time", required: true, info: "Si la salida es más temprano que la entrada, el turno termina al día siguiente." },
    { name: "secondStartTime", label: "Regresa a las", type: "time", showIf: { field: "kind", in: ["SPLIT"] }, info: "Hora en que vuelve a entrar después de su descanso largo." },
    { name: "secondEndTime", label: "Sale a las", type: "time", showIf: { field: "kind", in: ["SPLIT"] } },
    { name: "breakMinutes", label: "Comida o descanso (minutos)", type: "number", min: 0, required: true, info: "Minutos para comer dentro del turno. Se restan de las horas trabajadas." },
    { name: "color", label: "Color", type: "color", info: "Color con que se ve el turno en la cuadrícula." },
  ];
}
