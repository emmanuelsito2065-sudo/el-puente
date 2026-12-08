import type { FieldDef, Option } from "@/components/shared/entity-form";

export function questionnaireFields(positions: Option[]): FieldDef[] {
  return [
    { name: "name", label: "Nombre", required: true, full: true, placeholder: "P. ej. Cuestionario exprés — Cajera", info: "Use un nombre que diga para qué puesto es." },
    { name: "positionId", label: "Puesto", type: "select", options: positions, emptyLabel: "Para cualquier puesto", info: "Si lo elige, en el paso 5 se propone este cuestionario para las vacantes de ese puesto." },
    { name: "formUrl", label: "Enlace de Google Forms", placeholder: "https://forms.gle/…", full: true, info: "Cree el formulario en Google Forms con preguntas abiertas (sin calificación automática), copie el enlace «Enviar» y péguelo aquí. Las respuestas las revisa usted en Google Forms." },
    { name: "description", label: "Preguntas o notas (opcional)", type: "textarea", rows: 5, full: true, placeholder: "Escriba aquí las preguntas que tiene el formulario, para tenerlas a la mano.", info: "Sirve de respaldo: así sabe qué se preguntó aunque cambie el formulario." },
    { name: "isActive", label: "Activo", type: "checkbox", placeholder: "Activo (se puede usar en el paso 5)" },
  ];
}
