import type { FieldDef } from "@/components/shared/entity-form";

export const planMonthFields: FieldDef[] = [
  { name: "baseWeek", label: "Semana modelo (cualquier día de esa semana)", type: "date", required: true, full: true, info: "La semana que ya planeó y que quiere repetir. Se copian sus turnos y descansos." },
  { name: "rotate", label: "Rotar turnos", type: "checkbox", placeholder: "Cada semana, las personas del mismo puesto intercambian su turno", full: true, info: "Ejemplo: si Ana está en la mañana y Luis en la tarde, la semana siguiente Ana pasa a la tarde y Luis a la mañana. Así es parejo para todos." },
];
