import type { FieldDef } from "@/components/shared/entity-form";

export const hoursFields: FieldDef[] = [
  { name: "openTime", label: "Abre a las", type: "time", required: true, info: "Hora en que abre la tienda. Desde aquí se revisa que haya gente." },
  { name: "closeTime", label: "Cierra a las", type: "time", required: true },
  { name: "middayTime", label: "La tarde empieza a las", type: "time", required: true, info: "Divide el día en mañana y tarde para revisar los mínimos de cada grupo. Normalmente 12:00." },
  { name: "minStaff", label: "Mínimo de personas en la tienda", type: "number", min: 1, required: true, info: "Nunca debe haber menos de este número de personas mientras la tienda está abierta. Si baja, se marca en rojo." },
];

export function ruleFields(positionOpts: { value: string; label: string }[]): FieldDef[] {
  return [
    { name: "name", label: "Nombre del grupo", required: true, full: true, placeholder: "P. ej. Cajeras, Reparto y carga", info: "Cómo se llama este grupo de puestos en la tienda." },
    { name: "positionIds", label: "Puestos que cuentan en este grupo", type: "multicheck", options: positionOpts, full: true, info: "Marque los puestos cuya gente cuenta para este mínimo." },
    { name: "minMorning", label: "Mínimo en la mañana", type: "number", min: 0, required: true, info: "Cuántas personas de este grupo deben estar en la mañana, todo el tiempo." },
    { name: "minAfternoon", label: "Mínimo en la tarde", type: "number", min: 0, required: true },
  ];
}
