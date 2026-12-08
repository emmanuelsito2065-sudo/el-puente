import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export function manualApplicationFields(vacancies: Option[]): FieldDef[] {
  return [
    { name: "vacancyId", label: "Vacante", type: "select", options: vacancies, required: true, full: true, info: "La vacante a la que se postula. El candidato queda en la sucursal de esa vacante." },
    { name: "firstName", label: "Nombre(s)", required: true },
    { name: "lastName", label: "Apellidos", required: true },
    { name: "phone", label: "Teléfono o WhatsApp", type: "tel", required: true, info: "Para avisarle de la entrevista y enviarle el cuestionario." },
    { name: "email", label: "Correo (opcional)", type: "email" },
    { name: "source", label: "¿Cómo se enteró?", type: "select", options: options("ApplicationSource"), required: true, info: "Sirve para saber qué medio trae mejores candidatos." },
    { name: "availability", label: "Disponibilidad de horario", placeholder: "P. ej. Mañanas, puede sábados" },
    { name: "experience", label: "Experiencia (resumen)", type: "textarea", rows: 3, full: true },
    { name: "consent", label: "Aviso de privacidad", type: "checkbox", required: true, full: true, placeholder: "El candidato conoce y acepta el aviso de privacidad para candidatos", info: "Es obligatorio por ley antes de guardar sus datos. Muéstrele o léale el aviso (Más opciones → Aviso de privacidad)." },
  ];
}
