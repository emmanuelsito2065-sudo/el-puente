import type { FieldDef, Option } from "@/components/shared/entity-form";

/** Descripción del puesto (O4): objetivo, jefe, perfil y habilidades. Las responsabilidades se agregan una por una. */
export function positionFields(bopts: Option[], dopts: Option[], popts: Option[]): FieldDef[] {
  return [
    { name: "title", label: "Nombre del puesto", required: true, placeholder: "P. ej. Cajera, Repartidor, Encargado de sucursal", info: "Cómo se llama el puesto, no la persona. Varias personas pueden ocupar el mismo puesto." },
    { name: "branchId", label: "Sucursal", type: "select", options: bopts, required: true, info: "La sucursal donde existe este puesto. «Corporativo» es para puestos de la dirección que ven todas las sucursales." },
    { name: "departmentId", label: "Departamento", type: "select", options: dopts, emptyLabel: "Sin departamento", filterBy: "branchId", info: "Área a la que pertenece (Ventas, Almacén…). Solo aparecen los de la sucursal elegida y los generales.", emptyHint: { text: "Esta sucursal aún no tiene departamentos.", href: "/organizacion/departamentos", linkLabel: "Crear departamentos" } },
    { name: "reportsToId", label: "Jefe directo (puesto)", type: "select", options: popts, emptyLabel: "Ninguno (nivel más alto)", filterBy: "branchId", info: "El puesto al que reporta. Con esto se dibuja el organigrama automáticamente." },
    { name: "headcount", label: "Número de plazas", type: "number", min: 0, required: true, info: "Cuántas personas debe haber en este puesto. Si hay menos, el organigrama muestra «vacante»." },
    { name: "objective", label: "Objetivo del puesto", type: "textarea", rows: 2, full: true, placeholder: "Para qué existe el puesto, en una o dos frases.", info: "Ejemplo: «Atender a los clientes en caja con rapidez y cuadrar el efectivo al final del turno sin diferencias.»" },
    { name: "requirements", label: "Perfil y habilidades", type: "textarea", full: true, placeholder: "Escolaridad, experiencia, habilidades y actitudes que pide el puesto.", info: "Escriba requisitos reales del trabajo (p. ej. «cargar hasta 25 kg», «manejo de efectivo»), no de género o edad." },
    { name: "functions", label: "Funciones generales (opcional)", type: "textarea", rows: 2, full: true, info: "Resumen de lo que hace. El detalle va en «Responsabilidades», una por una y con su frecuencia." },
    { name: "indicators", label: "Cómo se mide (opcional)", type: "textarea", rows: 2, full: true, info: "Indicadores del puesto: p. ej. «diferencias de caja = $0», «entregas a tiempo»." },
    { name: "authority", label: "Qué puede decidir (opcional)", type: "textarea", rows: 2, full: true, info: "Decisiones que puede tomar sin pedir permiso: p. ej. «autorizar cambios de producto hasta $200»." },
  ];
}
