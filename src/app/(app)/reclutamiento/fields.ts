import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

/** «Nueva vacante»: solo 9 datos (RC5). La descripción, requisitos y perfil se escriben en «Reclutamiento 10 pasos». */
export function vacancyFields(o: { branches: Option[]; departments: Option[]; users: Option[] }): FieldDef[] {
  return [
    { name: "title", label: "Nombre de la vacante", required: true, placeholder: "P. ej. Cajera turno matutino", info: "Cómo verán la vacante los candidatos. Escriba el puesto, sin pedir género: «Cajera o cajero», «Repartidor(a)»." },
    { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true, info: "Dónde trabajará la persona. La vacante, sus candidatos y su capacitación quedan solo en esta sucursal." },
    { name: "departmentId", label: "Departamento (opcional)", type: "select", options: o.departments, emptyLabel: "Sin departamento", filterBy: "branchId", info: "Área donde trabajará. Solo aparecen los de la sucursal elegida." },
    { name: "employmentType", label: "Tipo de contratación", type: "select", options: options("EmploymentType"), required: true, info: "Tiempo completo, medio tiempo, temporal… Se usa al contratar para no volver a capturarlo." },
    { name: "openings", label: "Número de plazas", type: "number", min: 1, required: true, info: "Cuántas personas necesita contratar para esta vacante." },
    { name: "schedule", label: "Horario", placeholder: "P. ej. Lunes a sábado de 6:30 a 14:30, descanso entre semana", info: "Escríbalo como se lo diría al candidato. El horario real por día se arma después en Horarios." },
    { name: "closesAt", label: "Fecha de cierre", type: "date", info: "Último día para recibir solicitudes. Después de esta fecha el enlace público deja de funcionar." },
    { name: "salaryMin", label: "Sueldo inicial", type: "money", info: "Lo que gana la persona al entrar (por el periodo que acostumbre: semana o quincena)." },
    { name: "salaryMax", label: "Sueldo máximo posible", type: "money", info: "Hasta cuánto puede llegar a ganar en este puesto con buen desempeño, bonos o antigüedad. Opcional." },
    { name: "showSalary", label: "Mostrar sueldo", type: "checkbox", placeholder: "Mostrar el sueldo en la publicación", info: "Si lo marca, el sueldo aparece en la página pública de la vacante. Mostrarlo suele atraer más candidatos." },
    { name: "ownerUserId", label: "Responsable del proceso", type: "select", options: o.users, emptyLabel: "Yo", info: "Quien revisa las solicitudes y recibe los avisos de nuevos candidatos." },
  ];
}
